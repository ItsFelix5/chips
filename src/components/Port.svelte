<script lang="ts">
	import {get} from 'svelte/store';
	import type {ChipInstance, Port} from '../lib/types';
	import {getPortY} from '../lib/util';

	let {chip, port, connecting = $bindable()}: {chip: ChipInstance; port: Port; connecting?: Port} = $props();
	let value = port.value;
</script>

<div
	class="port"
	onmousedown={e => {
		e.stopPropagation();
		if (e.button != 0 || connecting) return;
		connecting = port.getConnected() || undefined;
		if (connecting) port.connectedTo.set(null);
		else connecting = port;
	}}
	style="{port.in ? 'left' : 'right'}: -5px; top: {getPortY(port, chip.ports)}px; background-color: {$value ? '#5efc7e' : '#ff7b7b'};"
></div>

<style>
	.port {
		position: absolute;
		width: 10px;
		height: 10px;
		border-radius: 50%;
		cursor: pointer;
	}
</style>
