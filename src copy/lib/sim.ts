import type {Gate, Wire} from './types';

export type Val = 0 | 1 | null;

export function evaluate(gates: Gate[], wires: Wire[], inputOverrides?: Map<string, 0 | 1 | null>) {
	// simple propagation: track outputs by gateId:port
	const outMap = new Map<string, Val>();

	// helper to read a port value by resolving which wire(s) drive it
	// allow multiple drivers: resolution rule:
	// - if any driver is 1 => 1
	// - else if all drivers are 0 and at least one driver exists => 0
	// - else => null (floating/unknown)
	function readPort(gid: string, port: string): Val {
		// find all wires whose to matches
		const ws = wires.filter(w => w.to.gateId === gid && w.to.port === port);
		if (ws.length === 0) return null;
		let saw0 = false;
		let saw1 = false;
		for (const w of ws) {
			// read the named output from the driving gate according to the from.port
			const key = `${w.from.gateId}:${w.from.port}`;
			const v = outMap.get(key);
			if (v === 1) saw1 = true;
			else if (v === 0) saw0 = true;
		}
		if (saw1) return 1;
		if (saw0 && !saw1) return 0;
		return null;
	}

	// initialize inputs: INPUT gate type uses its 'out' initial value encoded into gate.x sign? (not ideal)
	// For now treat INPUT gates as floating (null) — UI will supply initial values later via a map.

	// We'll perform fixed-point iterations: compute outputs from gate functions using current inputs
	const maxIter = 10;
	for (let iter = 0; iter < maxIter; iter++) {
		let changed = false;
		for (const g of gates) {
			let newVal: Val = null;
			if (g.type === 'AND') {
				const a = readPort(g.id, 'a');
				const b = readPort(g.id, 'b');
				if (a === 1 && b === 1) newVal = 1;
				else if (a === 0 || b === 0) newVal = 0;
				else newVal = null;
			} else if (g.type === 'OR') {
				const a = readPort(g.id, 'a');
				const b = readPort(g.id, 'b');
				if (a === 1 || b === 1) newVal = 1;
				else if (a === 0 && b === 0) newVal = 0;
				else newVal = null;
			} else if (g.type === 'NOT') {
				const v = readPort(g.id, 'in');
				if (v === 1) newVal = 0;
				else if (v === 0) newVal = 1;
				else newVal = null;
			} else if (g.type === 'INPUT') {
				// input gate: check overrides first
				if (inputOverrides && inputOverrides.has(g.id)) {
					newVal = inputOverrides.get(g.id) ?? null;
				} else {
					newVal = outMap.get(`${g.id}:out`) ?? null;
				}
			} else if (g.type === 'OUTPUT') {
				// outputs just mirror their 'in'
				const v = readPort(g.id, 'in');
				newVal = v;
			} else if (g.type === 'ADDER') {
				const a = readPort(g.id, 'a');
				const b = readPort(g.id, 'b');
				const cin = readPort(g.id, 'cin');
				// truth table: sum = a xor b xor cin; cout = majority(a,b,cin)
				function bit(v: Val) {
					return v === 1 ? 1 : v === 0 ? 0 : null;
				}
				const bits = [bit(a), bit(b), bit(cin)];
				// if any are null and none are 1, result is null unless resolvable
				let knownCount = 0;
				let ones = 0;
				for (const v of bits) {
					if (v === null) continue;
					knownCount++;
					if (v === 1) ones++;
				}
				let sum: Val = null;
				let cout: Val = null;
				if (knownCount === 3) {
					sum = ones % 2 === 1 ? 1 : 0;
					cout = ones >= 2 ? 1 : 0;
				} else if (ones > 0 && knownCount === 1) {
					// one known 1 and others unknown -> sum unknown, cout unknown
					sum = null;
					cout = null;
				} else if (knownCount > 0 && ones === 0 && knownCount === bits.length) {
					// all known and all 0
					sum = 0;
					cout = 0;
				} else {
					// fallback to null when ambiguous
					sum = null;
					cout = null;
				}
				// write named outputs
				outMap.set(`${g.id}:sum`, sum);
				outMap.set(`${g.id}:cout`, cout);
				// also set :out to sum for compatibility
				newVal = sum;
			}
			const key = `${g.id}:out`;
			const prev = outMap.get(key) ?? null;
			if (prev !== newVal) {
				changed = true;
				outMap.set(key, newVal);
			}
		}
		if (!changed) break;
	}

	// return a map with all named outputs (gateId:port -> val) and also
	// provide a compatibility mapping gateId -> out
	const res = new Map<string, Val>();
	for (const [k, v] of outMap) res.set(k, v ?? null);
	for (const g of gates) res.set(g.id, outMap.get(`${g.id}:out`) ?? null);
	return res;
}
