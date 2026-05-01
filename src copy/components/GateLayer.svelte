<script lang="ts">
	import GateComp from './Gate.svelte';
	import type {Gate, Wire, PortRef} from '../lib/types';
	export let gates: Gate[] = [];
	export let wires: Wire[] = [];
	export let gateValues = new Map<string, 0 | 1 | null>();
	export let selectedIds = new Set<string>();
	// portOffset/colorForVal not needed here; provided where used
	export let onGateDragStart: (e: any) => void;
	export let onPortClick: (d: any) => void;
	export let onBodyClick: (d: any) => void;
	export let onPortDown: (d: any) => void;
	export let isSelecting = false;
	export let selectStartSvg = {x: 0, y: 0};
	export let selectCurrentSvg = {x: 0, y: 0};
</script>

<div class="gate-layer-inner">
	{#each gates as gate (gate.id)}
		{@const api = {
			getValue: () => gateValues.get(gate.id) ?? null,
			getPortValue: (portName: string) => {
				if (portName === 'out') return gateValues.get(gate.id) ?? null;
				const ws = wires.filter(w => w.to.gateId === gate.id && w.to.port === portName);
				if (ws.length === 0) return null;
				let saw0 = false;
				let saw1 = false;
				for (const w of ws) {
					const v = gateValues.get(w.from.gateId + ':' + w.from.port) ?? gateValues.get(w.from.gateId);
					if (v === 1) saw1 = true;
					else if (v === 0) saw0 = true;
				}
				if (saw1) return 1;
				if (saw0 && !saw1) return 0;
				return null;
			},
		}}
		<GateComp
			{gate}
			selected={selectedIds.has(gate.id)}
			value={gateValues.get(gate.id)}
			{api}
			onDragStart={onGateDragStart}
			{onPortClick}
			{onBodyClick}
			{onPortDown}
		/>
	{/each}
	{#if isSelecting}
		{@const rx = Math.min(selectStartSvg.x, selectCurrentSvg.x)}
		{@const ry = Math.min(selectStartSvg.y, selectCurrentSvg.y)}
		{@const rw = Math.abs(selectCurrentSvg.x - selectStartSvg.x)}
		{@const rh = Math.abs(selectCurrentSvg.y - selectStartSvg.y)}
		<div
			class="selection-rect"
			style={'left:' + rx + 'px; top:' + ry + 'px; width:' + rw + 'px; height:' + rh + 'px;'}
		></div>
	{/if}
</div>
