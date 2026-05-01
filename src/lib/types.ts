import type {Readable, Writable} from 'svelte/store';

export const builtinChips: Chip[] = [
	{
		name: 'INPUT',
		ports: [{in: false, name: 'out'}],
	},
	{
		name: 'OUTPUT',
		ports: [{in: true, name: 'in'}],
	},
	{
		name: 'NOT',
		ports: [
			{in: true, name: 'in'},
			{in: false, name: 'out', get: inputs => !inputs[0]},
		],
	},
	{
		name: 'OR',
		ports: [
			{in: true, name: 'a'},
			{in: true, name: 'b'},
			{in: false, name: 'out', get: inputs => inputs[0] || inputs[1]},
		],
	},
	{
		name: 'AND',
		ports: [
			{in: true, name: 'a'},
			{in: true, name: 'b'},
			{in: false, name: 'out', get: inputs => inputs[0] && inputs[1]},
		],
	},
];

export interface State {
	name: string;
	scale: number;
	x: number;
	y: number;
	chips: ChipInstance[];
}

export interface ChipInstance {
	id: string;
	name: string;
	x: number;
	y: number;
	ports: Port[];
}

export interface Chip {
	name: string;
	ports: {
		in: boolean;
		name: string;
		get?: (inputs: boolean[]) => boolean;
	}[];
}

export interface Port {
	name: string;
	in: boolean;
	chip: string;
	connectedTo: Writable<{name: string; chip: string} | null>;
	value: Readable<boolean>;
	get?: (inputs: boolean[]) => boolean;
	getConnected: () => Port | null;
}

export interface SerializedState {
	name: string;
	scale: number;
	x: number;
	y: number;
	chips: {
		id: string;
		name: string;
		x: number;
		y: number;
		ports: {
			name: string;
			chip: string;
			value?: boolean;
			connectedTo: {name: string; chip: string} | null;
		}[];
	}[];
}
