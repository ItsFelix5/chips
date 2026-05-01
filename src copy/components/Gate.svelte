<script lang="ts">
	const {gate, value = null, api, onDragStart, onBodyClick, onPortDown, onPortClick, selected = false} = $props();

	// pointer interaction tracking: only treat as click when pointerup occurs
	// without significant movement. Dispatch 'dragstart' only after the
	// pointer has moved beyond a small threshold. This prevents body clicks
	// (which toggle INPUTs) from firing when the user is dragging a gate.
	let isDragging = false;
	let pointerId: number | null = null;
	let startClientX = 0;
	let startClientY = 0;
	let gateEl: Element | null = null;
	let startCtrl = false;

	// port click tracking (shared, only active during a port pointerdown)
	let activePortDown: {id: number; startX: number; startY: number; portName: string; gateId: string} | null = null;

	function onWindowPortMove(pe: PointerEvent) {
		if (!activePortDown) return;
		if (pe.pointerId !== activePortDown.id) return;
		const dx = pe.clientX - activePortDown.startX;
		const dy = pe.clientY - activePortDown.startY;
		if (dx * dx + dy * dy > 25) {
			activePortDown = null;
		}
	}

	function onWindowPortUp(pe: PointerEvent) {
		if (!activePortDown) return;
		if (pe.pointerId !== activePortDown.id) return;
		const dx = pe.clientX - activePortDown.startX;
		const dy = pe.clientY - activePortDown.startY;
		const portName = activePortDown.portName;
		const gateId = activePortDown.gateId;
		activePortDown = null;
		if (dx * dx + dy * dy <= 25) {
			if (onPortClick) onPortClick({gate: gateId, port: portName});
		}
	}

	function pointerdown(e: PointerEvent) {
		// only start tracking when clicking the body (not ports)
		if ((e.target as Element).classList.contains('port')) return;
		pointerId = e.pointerId;
		startClientX = e.clientX;
		startClientY = e.clientY;
		isDragging = false;
		gateEl = e.currentTarget as Element;
		startCtrl = !!(e.ctrlKey || e.metaKey);
		try {
			gateEl.setPointerCapture(e.pointerId);
		} catch {}
	}

	function onWindowPointerMove(e: PointerEvent) {
		if (pointerId !== e.pointerId) return;
		const dx = e.clientX - startClientX;
		const dy = e.clientY - startClientY;
		const distSq = dx * dx + dy * dy;
		// threshold ~5px (squared = 25)
		if (!isDragging && distSq > 25) {
			isDragging = true;
			// signal dragstart using the original down coordinates so the
			// editor's centralized handler has a consistent starting point
			if (onDragStart) onDragStart({id: gate.id, clientX: startClientX, clientY: startClientY});
		}
		// while dragging, editor handles movement centrally; we don't emit move here
	}

	function onWindowPointerUp(e: PointerEvent) {
		if (pointerId !== e.pointerId) return;
		try {
			if (gateEl) gateEl.releasePointerCapture(e.pointerId);
		} catch {}
		const wasDragging = isDragging;
		isDragging = false;
		pointerId = null;
		gateEl = null;
		if (!wasDragging) {
			if (onBodyClick) onBodyClick({id: gate.id, ctrlKey: e.ctrlKey || startCtrl});
		}
	}

	import {computePorts} from '../lib/ports';
</script>

<svelte:window
	onpointermove={(e: PointerEvent) => {
		onWindowPointerMove(e);
		onWindowPortMove(e);
	}}
	onpointerup={(e: PointerEvent) => {
		onWindowPointerUp(e);
		onWindowPortUp(e);
	}}
/>

<div
	class="gate"
	class:selected
	data-gate={gate.id}
	role="button"
	tabindex="0"
	style="transform:translate({gate.x}px,{gate.y}px)"
	onpointerdown={pointerdown}
	onkeydown={(e: KeyboardEvent) => {
		if (e.key === 'Enter' || e.key === ' ') {
			e.preventDefault();
			if (onBodyClick) onBodyClick({id: gate.id});
		}
	}}
	aria-label={gate.type}
>
	<div class="label">{gate.type}</div>
	{#if gate.type === 'INPUT' || gate.type === 'OUTPUT'}
		<div class="val">{value === 1 ? '1' : value === 0 ? '0' : '-'}</div>
	{/if}
	<div class="ports">
		{#each computePorts(gate) as p (p.name)}
			{@const pv = api.getPortValue(p.name)}
			{@const pcolor = pv === 1 ? '#5efc7e' : pv === 0 ? '#ff7b7b' : '#7aa2ff'}
			<button
				class="port"
				style={`left:${p.x - 5}px; top:${p.y - 5}px; background:${pcolor}; box-shadow: 0 0 6px ${pcolor}44;`}
				aria-label={gate.type + ' port ' + p.name}
				data-port={p.name}
				onpointerdown={ev => {
					ev.stopPropagation();
					const portName = p.name;
					// start tracking pointer for this port so we can emit a portclick on pointerup
					const downId = (ev as PointerEvent).pointerId;
					const startX = (ev as PointerEvent).clientX;
					const startY = (ev as PointerEvent).clientY;
					if (onPortDown) onPortDown({gate: gate.id, port: portName, clientX: startX, clientY: startY});
					activePortDown = {id: downId, startX, startY, portName, gateId: gate.id};
				}}
			></button>
		{/each}
	</div>
</div>
