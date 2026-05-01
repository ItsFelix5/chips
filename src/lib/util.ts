import {derived, writable, type Writable} from 'svelte/store';
import type {Chip, ChipInstance, Port} from './types';

export function getPortY(port: Port, list: Port[]): number {
	const side = list.filter(p => p.in === port.in);
	if (side.length === 1) return 15;
	else return 8 + (side.indexOf(port) * 24) / (side.length - 1) - 5;
}

export function uid(): string {
	return Math.random().toString(36).slice(2, 9);
}

export function getPort(chips: ChipInstance[], port: {name: string; chip: string}) {
	return chips.find(c => c.id == port.chip)!.ports.find(p => p.name == port.name)!;
}
