<script lang="ts">
	import {Fullscreen} from '@lucide/svelte';
	import type {Chip, ChipInstance, Port, State} from '../lib/types';
	import ChipComp from './Chip.svelte';
	import {getPort, getPortY, uid} from '../lib/util';
	import {derived, get, writable, type Readable} from 'svelte/store';
	import Connection from './Connection.svelte';

	const {tab = $bindable(), chips}: {tab: State; chips: Chip[]} = $props();
	let container: HTMLElement = $state()!;
	let panning = $state(false);
	let moving = $state(false);
	let selection: {x: number; y: number} | null = $state(null);
	let prevSelected: ChipInstance[] = $state([]);
	let selected: ChipInstance[] = $state([]);
	let connecting: Port | undefined = $state();
	let mouse = $state({x: 0, y: 0});
	let snapped: Port | undefined = $state();
	let dontConnectTo: Port | undefined;

	export function addChip(chip: Chip, x?: number, y?: number) {
		if (x === undefined)
			x = container.offsetWidth / 2 + ((chip.ports.some(p => p.in) ? 300 : 0) - (chip.ports.some(p => !p.in) ? 300 : 0)) * tab.scale;
		if (y === undefined) {
			y = container.offsetHeight / 2;
			while (
				tab.chips.some(c => Math.abs(c.x - ((x - tab.x) / tab.scale - 45)) < 100 && Math.abs(c.y - ((y! - 40 - tab.y) / tab.scale - 20)) < 40)
			)
				y += 27;
		}

		const id = uid();
		const instance: ChipInstance = $state({
			id,
			name: chip.name,
			x: (x - tab.x) / tab.scale - 45,
			y: (y - 40 - tab.y) / tab.scale - 20,
			ports: chip.ports.map(p => ({
				...p,
				chip: id,
				connectedTo: writable(null),
				value: null as unknown as Readable<any>,
				getConnected: () => null,
			})),
		});
		instance.ports.forEach(p => {
			p.getConnected = () => {
				const port = get(p.connectedTo);
				return port ? tab.chips.find(c => c.id == port.chip)!.ports.find(p => p.name == port.name) || null : null;
			};
			p.value =
				chip.name == 'INPUT'
					? writable(false)
					: p.in
						? derived(p.connectedTo, (port, set) => {
								if (port) return getPort(tab.chips, port).value.subscribe(set);
								else set(false);
							})
						: derived(
								instance.ports.filter(port => port.in).map(port => port.value),
								inputs => p.get!(inputs)
							);
		});

		tab.chips.push(instance);
		selected.push(instance);
		return instance;
	}

	export function deleteSelected() {
		tab.chips.forEach(c =>
			c.ports.forEach(p => {
				if (selected.some(c => c.name == get(p.connectedTo)?.chip)) p.connectedTo.set(null);
			})
		);
		tab.chips = tab.chips.filter(c => !selected.includes(c));
		selected = prevSelected = [];
	}
	export const isMoving = () => moving;

	function select(e: MouseEvent) {
		if (!selection) return;
		const chips = tab.chips.filter(
			c =>
				c.x + 90 > (Math.min(selection!.x, mouse.x) - tab.x) / tab.scale &&
				c.x < (Math.max(selection!.x, mouse.x) - tab.x) / tab.scale &&
				c.y + 40 > (Math.min(selection!.y, mouse.y) - 40 - tab.y) / tab.scale &&
				c.y < (Math.max(selection!.y, mouse.y) - 40 - tab.y) / tab.scale
		);
		if (e.shiftKey) selected = prevSelected.filter(s => !chips.includes(s));
		else selected = prevSelected.concat(chips.filter(c => !prevSelected.includes(c)));
	}
</script>

<svelte:window
	onmousemove={e => {
		mouse = {x: e.clientX, y: e.clientY};
		if (panning) {
			tab.x += e.movementX;
			tab.y += e.movementY;
		}
		if (moving) {
			for (const chip of selected) {
				let x = ((chip as any)._x = ((chip as any)._x || chip.x) + e.movementX / tab.scale);
				let y = ((chip as any)._y = ((chip as any)._y || chip.y) + e.movementY / tab.scale);
				chip.x = tab.chips.find(c => !selected.includes(c) && Math.abs(x - c.x) < 20)?.x || x;
				chip.y = tab.chips.find(c => !selected.includes(c) && Math.abs(y - c.y) < 20)?.y || y;
			}
		}
		select(e);
	}}
	onmouseup={e => {
		if (e.button == 2) connecting = undefined;
		selected.forEach(chip => {
			(chip as any)._x = (chip as any)._y = undefined;
			chip.x = Math.round(chip.x / 5) * 5;
			chip.y = Math.round(chip.y / 5) * 5;
		});
		panning = false;
		selection = null;
		moving = false;
		prevSelected = selected;
	}}
	onkeydown={e => {
		if (e.ctrlKey && e.key === 'a') prevSelected = selected = tab.chips;
		else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected();
		else if (e.key === 'Escape') {
			connecting = undefined;
			selection = null;
			prevSelected = selected = [];
		} else if (e.key === ' ' && !panning) {
			panning = true;
		} else if (e.key === 'n' && connecting && !connecting.in) {
			addChip(chips.find(c => c.name === 'NOT')!, mouse.x, mouse.y)
				.ports.find(p => p.in)!
				.connectedTo.set(connecting);
			connecting = undefined;
		} else if (e.key === 'o' && connecting && !connecting.in) {
			addChip(chips.find(c => c.name === 'OUTPUT')!, mouse.x, mouse.y)
				.ports.find(p => p.in)!
				.connectedTo.set(connecting);
			connecting = undefined;
		} else if (e.key === 'f' && selected.length > 1) {
			let minX = Infinity,
				minY = Infinity,
				maxX = -Infinity,
				maxY = -Infinity;
			for (const g of selected) {
				minX = Math.min(minX, g.x);
				minY = Math.min(minY, g.y);
				maxX = Math.max(maxX, g.x + 90);
				maxY = Math.max(maxY, g.y + 40);
			}
			tab.x = (container.offsetWidth - (minX + maxX) * tab.scale) / 2;
			tab.y = (container.offsetHeight - 90 - (minY + maxY) * tab.scale) / 2;
		}
	}}
	onkeyup={e => {
		if (e.key === ' ') panning = false;
	}}
/>

<main
	bind:this={container}
	style:height="100%"
	style:position="relative"
	style:cursor={snapped ? 'pointer' : connecting ? 'move' : selection ? 'crosshair' : panning ? 'grabbing' : 'grab'}
	onwheel={e => {
		e.preventDefault();
		const newScale = Math.max(0.2, Math.min(10, tab.scale * (e.deltaY > 0 ? 0.9 : 1.1)));

		tab.x = e.clientX - ((e.clientX - tab.x) / tab.scale) * newScale;
		tab.y = e.clientY - 40 - ((e.clientY - 40 - tab.y) / tab.scale) * newScale;
		tab.scale = newScale;
	}}
	onmousedown={e => {
		e.preventDefault();
		if (moving) return;
		if (e.button == 1 || e.button == 2) panning = true;
		if (e.button == 0) {
			if (!e.ctrlKey && !e.shiftKey) prevSelected = selected = [];
			if (connecting && snapped) (connecting.in ? connecting : snapped).connectedTo.set(connecting.in ? snapped : connecting);
			else if (snapped) {
				connecting = snapped.getConnected() || undefined;
				if (connecting) {
					snapped.connectedTo.set(null);
					dontConnectTo = snapped;
				} else connecting = snapped;
				return;
			}
			dontConnectTo = connecting = undefined;
			selection = {x: e.clientX, y: e.clientY};
			select(e);
		}
	}}
	onmouseup={e => {
		if (connecting == snapped || snapped == dontConnectTo || e.button != 0) return;
		if (connecting && snapped) (connecting.in ? connecting : snapped).connectedTo.set(connecting.in ? snapped : connecting);
		dontConnectTo = connecting = undefined;
	}}
	onmousemove={e => {
		snapped = undefined;
		const mouseX = (e.clientX - tab.x) / tab.scale;
		const mouseY = (e.clientY - 40 - tab.y) / tab.scale;
		for (const chip of tab.chips) {
			if (chip.ports.includes(connecting!)) continue;
			for (const port of chip.ports) {
				if (connecting && port.in == connecting.in) continue;
				const portX = chip.x + (port.in ? -5 : 95);
				const portY = chip.y + getPortY(port, chip.ports) + 5;
				const dist = Math.hypot(portX - mouseX, portY - mouseY);
				if (dist < 15) {
					snapped = port;
					return;
				}
			}
		}
	}}
	ondragover={e => e.preventDefault()}
	ondrop={e => {
		e.preventDefault();
		const type = e.dataTransfer?.getData('application/x-chip');
		if (!type) return;
		const template = chips.find(c => c.name === type)!;

		addChip(template, e.clientX, e.clientY);
	}}
>
	<svg width="100%" height="100%" aria-hidden="true">
		<g transform={'translate(' + tab.x + ',' + tab.y + ') scale(' + tab.scale + ')'}>
			{#each tab.chips.flatMap(chip => chip.ports.map(port => ({chip, port}))) as { port, chip }}
				<Connection {tab} {chip} {port}></Connection>
			{/each}
			{#if connecting}
				<Connection {tab} {connecting} {snapped} {mouse}></Connection>
			{/if}
		</g>
	</svg>

	<div style:position="absolute" style:left="0" style:top="0" style:transform="translate({tab.x}px,{tab.y}px) scale({tab.scale})">
		{#each tab.chips as chip, i}
			<div
				style:position="absolute"
				style:left={chip.x + 'px'}
				style:top={chip.y + 'px'}
				onmousedown={e => {
					if (e.button != 0) return;
					if (!selected.includes(chip)) {
						if (!e.ctrlKey && !e.shiftKey) prevSelected = selected = [];
						selected.push(chip);
					}
					moving = true;
				}}
			>
				<ChipComp bind:chip={tab.chips[i]} bind:connecting selected={selected.includes(chip)} />
			</div>
		{/each}
	</div>
</main>
<button
	class="reset-view"
	onclick={() => {
		if (tab.chips.length === 0) {
			tab.x = 0;
			tab.y = 0;
			tab.scale = 1;
			return;
		}
		let minX = Infinity,
			minY = Infinity,
			maxX = -Infinity,
			maxY = -Infinity;
		for (const g of tab.chips) {
			minX = Math.min(minX, g.x);
			minY = Math.min(minY, g.y);
			maxX = Math.max(maxX, g.x + 90);
			maxY = Math.max(maxY, g.y + 40);
		}
		tab.scale = Math.max(
			0.2,
			Math.min((container.offsetWidth - 80) / Math.max(1, maxX - minX), (container.offsetHeight - 170) / Math.max(1, maxY - minY)) * 0.92
		);
		tab.x = (container.offsetWidth - (minX + maxX) * tab.scale) / 2;
		tab.y = (container.offsetHeight - 90 - (minY + maxY) * tab.scale) / 2;
	}}><Fullscreen /></button
>

{#if selection != null}
	<div
		class="selection-rect"
		style={'left:' +
			Math.min(selection.x, mouse.x) +
			'px; top:' +
			Math.min(selection.y, mouse.y) +
			'px; width:' +
			Math.abs(selection.x - mouse.x) +
			'px; height:' +
			Math.abs(selection.y - mouse.y) +
			'px;'}
	></div>
{/if}

<style>
	.reset-view {
		position: absolute;
		right: 12px;
		top: 50px;
		z-index: 100;
		background: #121217;
		border: 1px solid #333;
		padding: 6px;
		border-radius: 6px;
	}

	.selection-rect {
		position: absolute;
		border: 1px dashed rgba(200, 220, 255, 0.9);
		background: rgba(120, 150, 255, 0.08);
		pointer-events: none;
		z-index: 99;
	}
</style>
