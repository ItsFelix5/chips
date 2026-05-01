<script lang="ts">
	import type {Gate, Wire, PortRef} from '../lib/types';
	export let gates: Gate[] = [];
	export let wires: Wire[] = [];
	export let viewX = 0;
	export let viewY = 0;
	export let scale = 1;
	export let connecting: {from: PortRef; x: number; y: number} | null = null;
	export let gateValues = new Map<string, 0 | 1 | null>();
	export let portOffset: (g: Gate, portName: string) => {x: number; y: number};
	export let colorForVal: (v: 0 | 1 | null) => string;
	let svgEl: SVGSVGElement | null = null;
	// expose svg element so parent can bind if needed
	export {svgEl as svgElement};
</script>

<svg
	bind:this={svgEl}
	width="100%"
	height="100%"
	class="canvas"
	preserveAspectRatio="xMinYMin meet"
>
	<defs>
		<pattern
			id="grid"
			width="20"
			height="20"
			patternUnits="userSpaceOnUse"
			patternTransform={'translate(' + viewX + ',' + viewY + ') scale(' + scale + ')'}
		>
			<path
				d="M 20 0 L 0 0 0 20"
				fill="none"
				stroke="#182033"
				stroke-width="1"
			/>
		</pattern>
		<marker
			id="arrow"
			markerWidth="6"
			markerHeight="6"
			refX="6"
			refY="3"
			orient="auto"
		>
			<path
				d="M0,0 L6,3 L0,6 z"
				fill="#111"
			/>
		</marker>
	</defs>
	<rect
		x="0"
		y="0"
		width="100%"
		height="100%"
		fill="url(#grid)"
	/>
	<g transform={'translate(' + viewX + ',' + viewY + ') scale(' + scale + ')'}>
		{#each wires as w}
			{#if gates.find(g => g.id === w.from.gateId) && gates.find(g => g.id === w.to.gateId)}
				{@const g1 = gates.find(g => g.id === w.from.gateId)!}
				{@const g2 = gates.find(g => g.id === w.to.gateId)!}
				{@const off1 = portOffset(g1, w.from.port)}
				{@const off2 = portOffset(g2, w.to.port)}
				{@const p1 = {x: g1.x + off1.x, y: g1.y + off1.y}}
				{@const p2 = {x: g2.x + off2.x, y: g2.y + off2.y}}
				{@const driverVal = gateValues.get(w.from.gateId + ':' + w.from.port) ?? gateValues.get(w.from.gateId) ?? null}
				{@const stroke = colorForVal(driverVal)}
				<path
					d={'M' + p1.x + ',' + p1.y + ' C' + (p1.x + 50) + ',' + p1.y + ' ' + (p2.x - 50) + ',' + p2.y + ' ' + p2.x + ',' + p2.y}
					{stroke}
					fill="none"
					stroke-width="3"
					stroke-linecap="round"
				/>
			{/if}
		{/each}
		{#if connecting}
			{@const fromGate = gates.find(g => g.id === connecting!.from.gateId)}
			{@const fromPortOff = fromGate ? portOffset(fromGate, connecting!.from.port) : {x: 0, y: 0}}
			{@const start = fromGate ? {x: fromGate.x + fromPortOff.x, y: fromGate.y + fromPortOff.y} : {x: connecting.x, y: connecting.y}}
			{@const sourceVal =
				gateValues.get(connecting!.from.gateId + ':' + connecting!.from.port) ?? gateValues.get(connecting!.from.gateId) ?? null}
			{@const previewStroke = colorForVal(sourceVal)}
			<path
				d={'M' +
					start.x +
					',' +
					start.y +
					' C' +
					(start.x + 50) +
					',' +
					start.y +
					' ' +
					(connecting.x - 50) +
					',' +
					connecting.y +
					' ' +
					connecting.x +
					',' +
					connecting.y}
				stroke={previewStroke}
				fill="none"
				stroke-width="3"
				stroke-dasharray="6 4"
				stroke-linecap="round"
			/>
		{/if}
	</g>
</svg>
