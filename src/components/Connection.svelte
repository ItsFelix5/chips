<script lang="ts">
	import {onDestroy} from 'svelte';
	import type {ChipInstance, Port, State} from '../lib/types';
	import {getPort, getPortY} from '../lib/util';

	const {
		tab,
		chip,
		port,
		connecting,
		mouse,
		snapped,
	}: {tab: State; chip?: ChipInstance; port?: Port; connecting?: Port; mouse?: {x: number; y: number}; snapped?: Port} = $props();

	let x1 = $state(0),
		y1 = $state(0),
		x2 = $state(0),
		y2 = $state(0),
		color = $state('#7aa2ff');

	let target = $state<{name: string; chip: string} | null>(null);
	let targetPort: Port | null = null;
	let currentValue = $state(false);

	let unsubConnectedTo: (() => void) | null = null;
	let unsubTargetValue: (() => void) | null = null;
	let unsubSourceValue: (() => void) | null = null;

	// subscribe to a store (Readable<boolean>) and update color reactively
	function subscribeSource(store: {subscribe: (fn: (v: any) => void) => () => void} | null) {
		unsubSourceValue?.();
		unsubSourceValue = null;
		if (!store) {
			currentValue = false;
			color = '#7aa2ff';
			return;
		}
		unsubSourceValue = store.subscribe(v => {
			currentValue = !!v;
			color = currentValue ? '#5efc7e' : '#ff7b7b';
		});
	}

	// reactively subscribe to the port.connectedTo to track target changes
	$effect(() => {
		// cleanup previous
		unsubConnectedTo?.();
		unsubConnectedTo = null;
		unsubTargetValue?.();
		unsubTargetValue = null;

		if (!port) return;

		unsubConnectedTo = port.connectedTo.subscribe(t => {
			target = t;
			if (t) {
				// find the target port and subscribe to its value
				targetPort = getPort(tab.chips, t);
				unsubTargetValue?.();
				unsubTargetValue = targetPort.value.subscribe(v => {
					currentValue = !!v;
					color = currentValue ? '#5efc7e' : '#ff7b7b';
				});
				// source for this connection (the target port is the source of this visual)
				subscribeSource(targetPort.value);
			} else {
				targetPort = null;
				currentValue = false;
				color = '#7aa2ff';
				subscribeSource(null);
			}
		});
	});

	// main layout effect: compute positions and hook up connecting.value when drawing a live connection
	$effect(() => {
		// if drawing a live connection, use connecting.value as source
		if (connecting && mouse) {
			const connectingChip = tab.chips.find(c => c.id == connecting.chip)!;
			const snappedChip = tab.chips.find(c => c.id == snapped?.chip)!;

			let a = connectingChip.x + (connecting.in ? -5 : 95);
			let b = snapped ? snappedChip.x + (snapped.in ? -5 : 95) : (mouse.x - tab.x) / tab.scale;
			let c = connectingChip.y + getPortY(connecting, connectingChip.ports) + 5;
			let d = snapped ? snappedChip.y + getPortY(snapped, snappedChip.ports) + 5 : (mouse.y - 40 - tab.y) / tab.scale;

			x1 = connecting.in ? b : a;
			x2 = connecting.in ? a : b;
			y1 = connecting.in ? d : c;
			y2 = connecting.in ? c : d;

			// switch source subscription to connecting.value
			subscribeSource(connecting.value);
		} else if (chip && port && target) {
			const tgt = target as {name: string; chip: string};
			const targetChip = tab.chips.find(c => c.id == tgt.chip)!;
			const targetPortLocal = targetChip.ports.find(p => p.name == tgt.name)!;
			x1 = targetChip.x + (targetPortLocal.in ? -5 : 95);
			x2 = chip.x + (port.in ? -5 : 95);
			y1 = targetChip.y + getPortY(targetPortLocal, targetChip.ports) + 5;
			y2 = chip.y + getPortY(port, chip.ports) + 5;
			// color is maintained by the subscription to the source port above
		} else {
			// nothing to draw
			color = '#7aa2ff';
			subscribeSource(null);
		}
	});

	onDestroy(() => {
		unsubConnectedTo?.();
		unsubConnectedTo = null;
		unsubTargetValue?.();
		unsubTargetValue = null;
		unsubSourceValue?.();
		unsubSourceValue = null;
	});
</script>

{#if connecting || target}
	<path
		d="M{x1},{y1} C{x1 + 50},{y1} {x2 - 50},{y2} {x2},{y2}"
		stroke={color}
		fill="none"
		stroke-width="3"
		stroke-linecap="round"
		stroke-dasharray={connecting ? '6 4' : null}
	/>
{/if}
