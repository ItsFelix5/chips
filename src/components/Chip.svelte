<script lang="ts">
	import {get, type Writable} from 'svelte/store';
	import type {ChipInstance, Port} from '../lib/types';
	import PortComp from './Port.svelte';

	let {chip = $bindable(), connecting = $bindable(), selected}: {chip: ChipInstance; connecting?: Port; selected: boolean} = $props();
	let pos = {x: 0, y: 0};
</script>

<div
	class="chip"
	style:border={selected ? '2px solid #7aa2ff' : '1px solid #222'}
	onmousedown={e => (pos = {x: e.clientX, y: e.clientY})}
	onclick={e => {
		if (chip.name == 'INPUT' && Math.abs(pos.x - e.clientX) * Math.abs(pos.y - e.clientY) < 10)
			(chip.ports[0].value as Writable<boolean>).set(!get(chip.ports[0].value));
	}}
>
	{chip.name}
</div>
{#each chip.ports as port}
	<PortComp {port} {chip} bind:connecting />
{/each}

<style>
	.chip {
		width: 90px;
		height: 40px;
		background-color: #111;
		border-radius: 4px;
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.6);
		cursor: move;
		display: flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
	}
</style>
