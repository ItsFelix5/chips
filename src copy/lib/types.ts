export type GateType = 'AND' | 'OR' | 'NOT' | 'INPUT' | 'OUTPUT' | 'ADDER';

export interface State {
	name: string;
	gates: Gate[];
	wires: Wire[];
	inputOverrides: Map<string, 0 | 1 | null>;
}

export interface Gate {
	id: string;
	type: GateType;
	x: number;
	y: number;
	rotation?: number;
}

export interface PortRef {
	gateId: string;
	port: string;
}

export interface Wire {
	id: string;
	from: PortRef;
	to: PortRef;
}
