import type {Gate} from './types';

const DEFAULT_WIDTH = 90;
const DEFAULT_HEIGHT = 40;

export function portNames(gate: Gate) {
	if (gate.type === 'NOT') return ['in', 'out'];
	if (gate.type === 'INPUT') return ['out'];
	if (gate.type === 'OUTPUT') return ['in'];
	if (gate.type === 'ADDER') return ['a', 'b', 'cin', 'sum', 'cout'];
	return ['a', 'b', 'out'];
}

export function isInputPortName(portName: string) {
	const inputNames = new Set(['a', 'b', 'in', 'cin']);
	return inputNames.has(portName);
}

// returns computed ports with positions relative to gate.x/gate.y
export function computePorts(gate: Gate, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT) {
	const names = portNames(gate);
	// split left (inputs) and right (outputs)
	const left: string[] = [];
	const right: string[] = [];
	for (const n of names) {
		if (isInputPortName(n)) left.push(n);
		else right.push(n);
	}

	const packs: Array<{side: 'left' | 'right'; names: string[]}> = [];
	if (left.length) packs.push({side: 'left', names: left});
	if (right.length) packs.push({side: 'right', names: right});

	const padding = 8;
	const results: {name: string; x: number; y: number}[] = [];

	for (const pack of packs) {
		const count = pack.names.length;
		if (count === 1) {
			const y = height / 2;
			const x = pack.side === 'left' ? 0 : width;
			results.push({name: pack.names[0], x, y});
			continue;
		}
		const available = Math.max(0, height - padding * 2);
		const step = count === 1 ? 0 : available / (count - 1);
		for (let i = 0; i < count; i++) {
			const y = padding + i * step;
			const x = pack.side === 'left' ? 0 : width;
			results.push({name: pack.names[i], x, y});
		}
	}

	// preserve original order from portNames
	return names.map(n => results.find(r => r.name === n) || {name: n, x: width, y: height / 2});
}

export function portOffset(gate: Gate, portName: string, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT) {
	const ports = computePorts(gate, width, height);
	const p = ports.find(x => x.name === portName);
	if (!p) return {x: 0, y: 0};
	return {x: p.x, y: p.y};
}
