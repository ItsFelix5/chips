<script lang="ts">
	import Canvas from './Canvas.svelte';
	import GateLayer from './GateLayer.svelte';
	import {onMount} from 'svelte';
	import type {Gate, GateType, Wire, PortRef} from '../lib/types';
	import {evaluate} from '../lib/sim';
	import {portOffset, portNames, isInputPortName} from '../lib/ports';
	import {uid} from '../lib/uid';
	import {
		saveToFile as persistSaveToFile,
		loadFromFile as persistLoadFromFile,
		loadFromLocalStorage as persistLoadFromLocalStorage,
		autosaveToLocalStorage,
	} from '../lib/persistence';
	import {clipboard as sharedClipboard, setClipboard, pasteClipboard as pasteFromClipboard} from '../lib/clipboard';

	// centralized state object so the whole editor state can be swapped out
	type EditorState = {
		gates: Gate[];
		wires: Wire[];
		inputOverrides: Map<string, 0 | 1 | null>;
		gateValues: Map<string, 0 | 1 | null>;
		connecting: {from: PortRef; x: number; y: number} | null;
		viewX: number;
		viewY: number;
		scale: number;
		isPanning: boolean;
		menuOpen: boolean;
		menuEl: HTMLElement | null;
		menuButtonEl: HTMLElement | null;
		suppressGlobalClose: boolean;
		// dragging / pan
		isDraggingGate: boolean;
		panStartX: number;
		panStartY: number;
		// selection
		selectedIds: Set<string>;
		isSelecting: boolean;
		selectStartClientX: number;
		selectStartClientY: number;
		selectCurrentClientX: number;
		selectCurrentClientY: number;
		selectStartSvg: {x: number; y: number};
		selectCurrentSvg: {x: number; y: number};
		selectionBase: Set<string>;
		// temporary pointers & hover
		hoveredPort: PortRef | null;
		lastPointerClientX: number | null;
		lastPointerClientY: number | null;
		// forwarded handlers
		currentDragMove: ((ev: PointerEvent) => void) | null;
		currentDragUp: ((ev: PointerEvent) => void) | null;
		// element refs
		svgEl: SVGSVGElement | null;
		gateLayerEl: HTMLDivElement | null;
		editorEl: HTMLDivElement | null;
	};

	let state = $state<EditorState>({
		gates: [] as Gate[],
		wires: [] as Wire[],
		inputOverrides: new Map<string, 0 | 1 | null>(),
		gateValues: new Map<string, 0 | 1 | null>(),
		// interaction state
		connecting: null,
		// pan & zoom
		viewX: 0,
		viewY: 0,
		scale: 1,
		isPanning: false,
		// context menu state for top-right button
		menuOpen: false,
		menuEl: null,
		menuButtonEl: null,
		// when saving we suppress the global outside-click close so native dialogs
		// or programmatic clicks don't close the menu prematurely
		suppressGlobalClose: false,
		// dragging / pan
		isDraggingGate: false,
		panStartX: 0,
		panStartY: 0,
		// selection
		selectedIds: new Set<string>(),
		isSelecting: false,
		selectStartClientX: 0,
		selectStartClientY: 0,
		selectCurrentClientX: 0,
		selectCurrentClientY: 0,
		selectStartSvg: {x: 0, y: 0},
		selectCurrentSvg: {x: 0, y: 0},
		selectionBase: new Set<string>(),
		// temporary pointers & hover
		hoveredPort: null,
		lastPointerClientX: null,
		lastPointerClientY: null,
		// forwarded handlers
		currentDragMove: null,
		currentDragUp: null,
		// element refs
		svgEl: null,
		gateLayerEl: null,
		editorEl: null,
	});

	$effect(() => {
		state.gateValues = evaluate(state.gates, state.wires, state.inputOverrides);
	});

	function handleGlobalPointerDown(ev: PointerEvent) {
		if (!state.menuOpen) return;
		if (state.suppressGlobalClose) return;
		const target = ev.target as Node | null;
		try {
			if (state.menuEl && (state.menuEl === target || state.menuEl.contains(target))) return;
			if (state.menuButtonEl && (state.menuButtonEl === target || state.menuButtonEl.contains(target))) return;
		} catch {}
		state.menuOpen = false;
	}

	async function handleSaveMenuItem() {
		try {
			await persistSaveToFile({gates: state.gates, wires: state.wires});
		} catch (err) {
			console.error('save failed', err);
		} finally {
			state.suppressGlobalClose = false;
			state.menuOpen = false;
		}
	}

	state.isDraggingGate = false;
	state.panStartX = 0;
	state.panStartY = 0;

	// selection state: set of selected gate ids
	state.selectedIds = new Set<string>();

	// rectangle selection state
	state.isSelecting = false;
	state.selectStartClientX = 0;
	state.selectStartClientY = 0;
	state.selectStartSvg = {x: 0, y: 0};
	state.selectCurrentSvg = {x: 0, y: 0};

	// selection base preserved at drag start so we can union/subtract during drag
	state.selectionBase = new Set<string>();

	function selectAll() {
		state.selectedIds = new Set(state.gates.map(g => g.id));
	}

	function deleteSelected() {
		const sel = new Set(state.selectedIds);
		if (sel.size === 0) return;
		state.gates = state.gates.filter(g => !sel.has(g.id));
		state.wires = state.wires.filter(w => !sel.has(w.from.gateId) && !sel.has(w.to.gateId));
		for (const id of sel) state.inputOverrides.delete(id);
		state.selectedIds = new Set();
	}

	function copySelected() {
		const sel = new Set(state.selectedIds);
		if (sel.size === 0) return;
		const copiedGates = state.gates.filter(g => sel.has(g.id)).map(g => ({...g}));
		const copiedWires = state.wires.filter(w => sel.has(w.from.gateId) && sel.has(w.to.gateId)).map(w => ({...w}));
		const overrides = new Map<string, 0 | 1 | null>();
		for (const g of copiedGates) {
			if (state.inputOverrides.has(g.id)) overrides.set(g.id, state.inputOverrides.get(g.id) ?? null);
		}
		setClipboard({gates: copiedGates, wires: copiedWires, inputOverrides: overrides});
	}

	function doPasteClipboard(startDragging: boolean = false) {
		const lastPointer =
			state.lastPointerClientX !== null && state.lastPointerClientY !== null && state.svgEl
				? clientToSvgPoint(state.lastPointerClientX, state.lastPointerClientY)
				: undefined;
		const res = pasteFromClipboard({lastPointer, svgEl: state.svgEl});
		if (!res) return;
		const {newGates, newWires, oldToNew} = res;
		state.gates = [...state.gates, ...newGates];
		state.wires = [...state.wires, ...newWires];
		if (sharedClipboard && sharedClipboard.inputOverrides) {
			state.inputOverrides = new Map(state.inputOverrides);
			for (const [oldId, val] of sharedClipboard.inputOverrides.entries()) {
				const nid = oldToNew.get(oldId);
				if (nid) state.inputOverrides.set(nid, val);
			}
		}
		if (startDragging) {
			state.selectedIds = new Set(newGates.map(g => g.id));
			const firstId = newGates[0] && newGates[0].id;
			if (firstId) {
				const clientX =
					state.lastPointerClientX ??
					(state.svgEl ? state.svgEl.getBoundingClientRect().left + state.svgEl.getBoundingClientRect().width / 2 : 0);
				const clientY =
					state.lastPointerClientY ??
					(state.svgEl ? state.svgEl.getBoundingClientRect().top + state.svgEl.getBoundingClientRect().height / 2 : 0);
				onGateDragStart({id: firstId, clientX, clientY});
			}
		}
	}

	function clientToSvgPoint(clientX: number, clientY: number) {
		if (!state.svgEl) return {x: clientX, y: clientY};
		// Use bounding rect + known view transform (translate(viewX, viewY) scale(scale)).
		// This avoids relying on getScreenCTM and works directly with our viewX/viewY/scale.
		const rect = state.svgEl.getBoundingClientRect();
		const svgClientX = clientX - rect.left;
		const svgClientY = clientY - rect.top;
		// apply inverse of current view transform: world = (svgClient - view) / scale
		const x = (svgClientX - state.viewX) / state.scale;
		const y = (svgClientY - state.viewY) / state.scale;
		return {x, y};
	}

	// use global pointermove so movement is detected even when pointer is over gates
	state.hoveredPort = null;
	state.lastPointerClientX = null;
	state.lastPointerClientY = null;

	function onWindowPointerMove(e: PointerEvent) {
		state.lastPointerClientX = e.clientX;
		state.lastPointerClientY = e.clientY;
		if (state.connecting) {
			const p = clientToSvgPoint(e.clientX, e.clientY);
			// find nearest port within threshold
			let nearest: {ref: PortRef; dist: number; pos: {x: number; y: number}} | null = null;
			for (const g of state.gates) {
				for (const pn of portNames(g)) {
					const off = portOffset(g, pn);
					const pos = {x: g.x + off.x, y: g.y + off.y};
					const dx = pos.x - p.x;
					const dy = pos.y - p.y;
					const d = Math.sqrt(dx * dx + dy * dy);
					if (d < 18 && (!nearest || d < nearest.dist)) nearest = {ref: {gateId: g.id, port: pn}, dist: d, pos};
				}
			}
			if (nearest) {
				state.hoveredPort = nearest.ref;
				state.connecting.x = nearest.pos.x;
				state.connecting.y = nearest.pos.y;
			} else {
				state.hoveredPort = null;
				state.connecting.x = p.x;
				state.connecting.y = p.y;
			}
			state.connecting = {...state.connecting};
		}
	}

	export function addGate(type: GateType) {
		// spawn centered in the editor using actual rect
		let x = 100 + state.gates.length * 20;
		let y = 60 + state.gates.length * 20;
		if (state.svgEl) {
			const r = state.svgEl.getBoundingClientRect();
			x = (r.width - 90) / 2;
			y = (r.height - 40) / 2;
		}
		x += type == 'INPUT' ? -200 : type == 'OUTPUT' ? 200 : 0;
		const pos = findFreeSpawnPosition(x, y);
		const id = uid('g_');
		state.gates = [...state.gates, {id, type, x: pos.x, y: pos.y}];
		// if this is an INPUT gate, give it an initial override (default 0)
		if (type === 'INPUT') {
			state.inputOverrides = new Map(state.inputOverrides);
			state.inputOverrides.set(id, 0);
		}
	}

	// centralized drag handling that respects pan & zoom
	function onGateDragStart(e: any) {
		const id: string = e.id;
		let start = clientToSvgPoint(e.clientX, e.clientY);
		// determine which gates should move: if the dragged gate is selected,
		// move the whole selection, otherwise move only the dragged gate and clear selection.
		let movingIds: string[] = [];
		if (state.selectedIds.has(id)) movingIds = Array.from(state.selectedIds);
		else {
			movingIds = [id];
			state.selectedIds = new Set([id]);
		}
		state.isDraggingGate = true;

		function onMovePointer(ev: PointerEvent) {
			const p = clientToSvgPoint(ev.clientX, ev.clientY);
			const dx = p.x - start.x;
			const dy = p.y - start.y;
			state.gates = state.gates.map(g => (movingIds.includes(g.id) ? {...g, x: g.x + dx, y: g.y + dy} : g));
			start = p;
		}

		function onUp(ev: PointerEvent) {
			// clear forwarding handlers
			state.currentDragMove = null;
			state.currentDragUp = null;
			// if dropped onto the palette (dock), delete the gate and its wires
			try {
				const paletteEl = document.querySelector('.palette') as HTMLElement | null;
				if (paletteEl) {
					const rect = paletteEl.getBoundingClientRect();
					// check if the pointerup client coordinates are inside the palette rect
					if (ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom) {
						// remove all moving gates
						state.gates = state.gates.filter(g => !movingIds.includes(g.id));
						// remove any wires connected to removed gates
						state.wires = state.wires.filter(w => !movingIds.includes(w.from.gateId) && !movingIds.includes(w.to.gateId));
						// remove any input overrides for removed gates
						state.inputOverrides = new Map(state.inputOverrides);
						for (const gid of movingIds) state.inputOverrides.delete(gid);
						// clear selection
						state.selectedIds = new Set();
						state.isDraggingGate = false;
						return;
					}
				}
			} catch {}
			state.isDraggingGate = false;
		}

		// forward window events to these handlers while dragging
		state.currentDragMove = onMovePointer;
		state.currentDragUp = onUp;
	}

	// forwarding slots used by static window handlers (already initialized in state)

	function handleWindowPointerMove(ev: PointerEvent) {
		try {
			onWindowPointerMove(ev);
		} catch {}
		if (state.currentDragMove) state.currentDragMove(ev);
	}

	function handleWindowPointerUp(ev: PointerEvent) {
		try {
			onWindowPointerUp(ev);
		} catch {}
		if (state.currentDragUp) state.currentDragUp(ev);
	}

	state.svgEl = null as SVGSVGElement | null;
	state.gateLayerEl = null as HTMLDivElement | null;
	state.editorEl = null as HTMLDivElement | null;
	// update gate-layer CSS variables when view transform changes
	$effect(() => {
		if (!state.gateLayerEl) return;
		state.gateLayerEl.style.setProperty('--viewx', state.viewX + 'px');
		state.gateLayerEl.style.setProperty('--viewy', state.viewY + 'px');
		state.gateLayerEl.style.setProperty('--scale', String(state.scale));
	});

	// toggle dragging class on editor when panning/dragging
	$effect(() => {
		if (!state.editorEl) return;
		if (state.isPanning || state.isDraggingGate) state.editorEl.classList.add('is-dragging');
		else state.editorEl.classList.remove('is-dragging');
	});

	function finishConnect(to: PortRef) {
		if (!state.connecting) return;
		// prevent connecting two input ports (e.g., two 'in'/'a'/'b' types)
		const fromPort = state.connecting.from.port;
		const toPort = to.port;
		if (isInputPortName(fromPort) && isInputPortName(toPort)) {
			// invalid connection, ignore
			state.connecting = null;
			return;
		}
		// also avoid self-connecting the same gate+port
		if (state.connecting.from.gateId === to.gateId && state.connecting.from.port === to.port) {
			state.connecting = null;
			return;
		}

		// allow multiple wires to drive the same input port (multiple drivers)
		// just add the new wire without removing existing ones
		state.wires = [...state.wires, {id: uid('w_'), from: state.connecting!.from, to}];
		state.connecting = null;
	}

	// reset the view to show all gates at the maximum zoom that still fits
	function resetView() {
		const all = state.gates;
		if (all.length === 0) {
			state.viewX = 0;
			state.viewY = 0;
			state.scale = 1;
			return;
		}
		// compute bounding box of gates
		let minX = Infinity,
			minY = Infinity,
			maxX = -Infinity,
			maxY = -Infinity;
		for (const g of all) {
			minX = Math.min(minX, g.x);
			minY = Math.min(minY, g.y);
			maxX = Math.max(maxX, g.x + 90);
			maxY = Math.max(maxY, g.y + 40);
		}
		const svgRect = state.svgEl?.getBoundingClientRect();
		if (!svgRect) return;
		const padding = 40;
		const availableW = svgRect.width - padding * 2;
		const availableH = svgRect.height - padding * 2;
		const worldW = Math.max(1, maxX - minX);
		const worldH = Math.max(1, maxY - minY);
		// compute scale so everything fits, then apply a small multiplicative padding factor
		const fitScale = Math.min(availableW / worldW, availableH / worldH);
		const paddingFactor = 0.92; // leave a small margin around content
		state.scale = Math.max(0.2, fitScale * paddingFactor);
		// center
		state.viewX = svgRect.width / 2 - ((minX + maxX) / 2) * state.scale;
		state.viewY = svgRect.height / 2 - ((minY + maxY) / 2) * state.scale;
	}

	// wrapper that delegates to persistence helper
	async function saveToFile() {
		await persistSaveToFile({gates: state.gates, wires: state.wires});
	}

	async function loadFromFile() {
		const txt = await persistLoadFromFile();
		if (txt) applyLoadedJson(txt, true);
	}

	function applyLoadedJson(text: string, startDragging: boolean = false) {
		try {
			const parsed = JSON.parse(text);
			if (!parsed) return;
			// Convert loaded data into an in-memory clipboard and reuse the
			// existing pasteClipboard logic so new ids are generated and
			// duplicate ids are avoided.
			const loadedGates = Array.isArray(parsed.gates) ? parsed.gates.map((g: any) => ({...g})) : [];
			const loadedWires = Array.isArray(parsed.wires) ? parsed.wires.map((w: any) => ({...w})) : [];
			setClipboard({gates: loadedGates, wires: loadedWires, inputOverrides: new Map()});
			// Paste will generate new ids and append the content safely; optionally start dragging
			doPasteClipboard(startDragging);
		} catch (err) {
			console.error('failed to load circuit', err);
		}
	}

	// find nearest port to a client coordinate (returns ref and svg pos) within threshold
	function findNearestPortAt(clientX: number, clientY: number, threshold = 18) {
		const p = clientToSvgPoint(clientX, clientY);
		let nearest: {ref: PortRef; dist: number; pos: {x: number; y: number}} | null = null;
		for (const g of state.gates) {
			for (const pn of portNames(g)) {
				const off = portOffset(g, pn);
				const pos = {x: g.x + off.x, y: g.y + off.y};
				const dx = pos.x - p.x;
				const dy = pos.y - p.y;
				const d = Math.sqrt(dx * dx + dy * dy);
				if (d < threshold && (!nearest || d < nearest.dist)) nearest = {ref: {gateId: g.id, port: pn}, dist: d, pos};
			}
		}
		return nearest;
	}

	function colorForVal(v: 0 | 1 | null) {
		if (v === 1) return '#5efc7e';
		if (v === 0) return '#ff7b7b';
		return '#7aa2ff';
	}

	// expose the whole state so it can be swapped out by the parent
	export {state};

	// use Svelte window and element event bindings instead of manually wiring addEventListener

	function onWindowPointerUp(ev: PointerEvent) {
		if (!state.connecting) return;
		const el = document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null;
		if (!el) return;
		const portEl = el.closest('.port') as HTMLElement | null;
		if (portEl) {
			const gateEl = portEl.closest('[data-gate]') as HTMLElement | null;
			if (gateEl) {
				const gid = gateEl.getAttribute('data-gate') || '';
				const portName = portEl.getAttribute('data-port') || '';
				finishConnect({gateId: gid, port: portName});
				return;
			}
		}
		if (state.hoveredPort) {
			finishConnect(state.hoveredPort);
			return;
		}
		state.connecting = null;
	}

	function onWindowKeyDown(ev: KeyboardEvent) {
		const tag = (document.activeElement && (document.activeElement as HTMLElement).tagName) || '';
		if (tag === 'INPUT' || tag === 'TEXTAREA' || (document.activeElement && (document.activeElement as HTMLElement).isContentEditable)) return;
		if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a') {
			ev.preventDefault();
			selectAll();
			return;
		}
		if (ev.key === 'Delete' || ev.key === 'Backspace') {
			ev.preventDefault();
			deleteSelected();
			return;
		}
		if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c') {
			ev.preventDefault();
			copySelected();
			return;
		}
		if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'v') {
			ev.preventDefault();
			doPasteClipboard();
			return;
		}
	}

	function onEditorDragOver(ev: DragEvent) {
		ev.preventDefault();
	}

	function onEditorDrop(ev: DragEvent) {
		ev.preventDefault();
		const type = ev.dataTransfer?.getData('application/x-gate-type');
		if (!type) return;
		const p = clientToSvgPoint(ev.clientX, ev.clientY);
		addGateAt(type as GateType, p.x - 45, p.y - 20);
	}

	function onEditorContextMenu(ev: MouseEvent) {
		ev.preventDefault();
	}

	function onEditorWheel(ev: WheelEvent) {
		ev.preventDefault();
		const delta = ev.deltaY;
		const factor = delta > 0 ? 0.9 : 1.1;
		const before = clientToSvgPoint(ev.clientX, ev.clientY);
		state.scale = Math.max(0.2, Math.min(6, state.scale * factor));
		const after = clientToSvgPoint(ev.clientX, ev.clientY);
		state.viewX += (after.x - before.x) * state.scale;
		state.viewY += (after.y - before.y) * state.scale;
	}

	function onEditorPointerDown(ev: PointerEvent) {
		ev.preventDefault();
		const target = ev.target as Element;
		// if clicked on a gate, don't start selection here
		if ((target as HTMLElement).closest('.gate')) return;
		if ((ev as PointerEvent).button === 0) {
			// start rectangular selection — preserve current selection so we'll combine/subtract
			state.isSelecting = true;
			state.selectStartClientX = ev.clientX;
			state.selectStartClientY = ev.clientY;
			state.selectCurrentClientX = ev.clientX;
			state.selectCurrentClientY = ev.clientY;
			state.selectStartSvg = clientToSvgPoint(ev.clientX, ev.clientY);
			state.selectCurrentSvg = state.selectStartSvg;
			// store base selection for union/subtract behavior during drag
			state.selectionBase = new Set(state.selectedIds);
			try {
				(ev.target as Element).setPointerCapture((ev as PointerEvent).pointerId);
			} catch {}
			return;
		}
		if ((ev as PointerEvent).button === 1 || (ev as PointerEvent).button === 2) {
			state.isPanning = true;
			state.panStartX = ev.clientX;
			state.panStartY = ev.clientY;
			try {
				(ev.target as Element).setPointerCapture((ev as PointerEvent).pointerId);
			} catch {}
		}
	}

	function onEditorPointerMove(ev: PointerEvent) {
		if (state.isSelecting) {
			state.selectCurrentClientX = ev.clientX;
			state.selectCurrentClientY = ev.clientY;
			state.selectCurrentSvg = clientToSvgPoint(ev.clientX, ev.clientY);
			// compute selection rect in svg-space
			const x1 = Math.min(state.selectStartSvg.x, state.selectCurrentSvg.x);
			const y1 = Math.min(state.selectStartSvg.y, state.selectCurrentSvg.y);
			const x2 = Math.max(state.selectStartSvg.x, state.selectCurrentSvg.x);
			const y2 = Math.max(state.selectStartSvg.y, state.selectCurrentSvg.y);
			const intersected = new Set<string>();
			for (const g of state.gates) {
				// gate box approximate: width 90, height 40
				const gx1 = g.x;
				const gy1 = g.y;
				const gx2 = g.x + 90;
				const gy2 = g.y + 40;
				const intersects = !(gx2 < x1 || gx1 > x2 || gy2 < y1 || gy1 > y2);
				if (intersects) intersected.add(g.id);
			}
			// if Shift is held, subtract intersected from base selection; otherwise union
			if (ev.shiftKey) {
				const next = new Set(state.selectionBase);
				for (const id of intersected) next.delete(id);
				state.selectedIds = next;
			} else {
				const next = new Set(state.selectionBase);
				for (const id of intersected) next.add(id);
				state.selectedIds = next;
			}
			return;
		}
		if (!state.isPanning) return;
		const dx = ev.clientX - state.panStartX;
		const dy = ev.clientY - state.panStartY;
		state.panStartX = ev.clientX;
		state.panStartY = ev.clientY;
		state.viewX += dx;
		state.viewY += dy;
	}

	function onEditorPointerUp(ev: PointerEvent) {
		if (state.isSelecting) {
			// determine whether this was a click (no significant move) or a drag-select
			const dx = ev.clientX - state.selectStartClientX;
			const dy = ev.clientY - state.selectStartClientY;
			const distSq = dx * dx + dy * dy;
			const CLICK_THRESH_SQ = 25; // ~5px
			state.isSelecting = false;
			try {
				(ev.target as Element).releasePointerCapture((ev as PointerEvent).pointerId);
			} catch {}
			if (distSq <= CLICK_THRESH_SQ) {
				// treat as plain click on canvas: clear selection
				state.selectedIds = new Set();
				state.selectionBase = new Set();
			}
			// if it was a drag (distSq > threshold), selectedIds was already updated during move
			return;
		}
		if (state.isPanning) {
			state.isPanning = false;
			try {
				(ev.target as Element).releasePointerCapture((ev as PointerEvent).pointerId);
			} catch {}
		}
	}

	// handlers passed to GateLayer/GateComp
	function handleGatePortClick(detail: any) {
		const portRef: PortRef = {gateId: detail.gate, port: detail.port};
		if (state.connecting) {
			finishConnect(portRef);
			return;
		}
		const g = state.gates.find(x => x.id === detail.gate);
		if (g && g.type === 'INPUT' && detail.port === 'out') {
			state.inputOverrides = new Map(state.inputOverrides);
			const prev = state.inputOverrides.get(detail.gate);
			if (prev === undefined) state.inputOverrides.set(detail.gate, 1);
			else state.inputOverrides.set(detail.gate, prev === 1 ? 0 : 1);
		}
	}

	function handleGateBodyClick(detail: any) {
		const id = (detail && detail.id) || '';
		if (state.connecting && state.hoveredPort) {
			finishConnect(state.hoveredPort);
			return;
		}
		if (detail && (detail.ctrlKey || detail.metaKey)) {
			state.selectedIds = new Set(state.selectedIds);
			if (state.selectedIds.has(id)) state.selectedIds.delete(id);
			else state.selectedIds.add(id);
			return;
		}
		state.selectedIds = new Set([id]);
		const gate = state.gates.find(g => g.id === id);
		if (!gate || gate.type !== 'INPUT') return;
		state.inputOverrides = new Map(state.inputOverrides);
		const prev = state.inputOverrides.get(id) ?? state.gateValues.get(id) ?? null;
		const flipped = prev === 1 ? 0 : 1;
		state.inputOverrides.set(id, flipped);
	}

	function handleGatePortDown(detail: any) {
		const portRef: PortRef = {gateId: detail.gate, port: detail.port};
		const nearest = findNearestPortAt(detail.clientX, detail.clientY);
		const snapRef = state.hoveredPort ?? (nearest ? nearest.ref : null);
		if (!state.connecting) {
			const startPos = nearest ? nearest.pos : clientToSvgPoint(detail.clientX, detail.clientY);
			state.connecting = {from: portRef, x: startPos.x, y: startPos.y};
		} else {
			const target = snapRef ?? portRef;
			finishConnect(target);
		}
	}

	// add gate at specific svg coordinates (x,y are svg-space top-left of gate)
	function addGateAt(type: GateType, x: number, y: number) {
		const pos = findFreeSpawnPosition(x, y);
		const id = uid('g_');
		state.gates = [...state.gates, {id, type, x: pos.x, y: pos.y}];
		if (type === 'INPUT') {
			state.inputOverrides = new Map(state.inputOverrides);
			state.inputOverrides.set(id, 0);
		}
	}

	// when spawning a gate, if there's already a gate at that location
	// shift the new gate downward until it's clear. Uses gate size 90x40.
	function findFreeSpawnPosition(x: number, y: number) {
		let nx = x;
		let ny = y;
		const w = 90;
		const h = 40;
		let tries = 0;
		while (state.gates.some(g => Math.abs(g.x - nx) < w && Math.abs(g.y - ny) < h)) {
			ny += h + 8;
			tries += 1;
			if (tries > 50) break;
		}
		return {x: nx, y: ny};
	}

	// toggle a body class so the palette can lower itself while dragging a gate
	$effect(() => {
		try {
			if (state.isDraggingGate) document.body.classList.add('is-dragging-gate');
			else document.body.classList.remove('is-dragging-gate');
		} catch {}
	});

	// autosave using persistence helper
	$effect(() => {
		try {
			const payload = {
				gates: state.gates,
				wires: state.wires,
				inputOverrides: Array.from(state.inputOverrides.entries()),
			};
			autosaveToLocalStorage(payload);
		} catch {}
	});

	onMount(() => {
		try {
			const txt = persistLoadFromLocalStorage();
			if (txt) applyLoadedJson(txt);
		} catch {}
	});
</script>

<svelte:window
	onpointermove={handleWindowPointerMove}
	onpointerup={handleWindowPointerUp}
	onkeydown={onWindowKeyDown}
	onpointerdown={handleGlobalPointerDown}
/>

<div
	bind:this={state.editorEl}
	class="editor"
	role="application"
	aria-label="Circuit editor"
	ondragover={onEditorDragOver}
	ondrop={onEditorDrop}
	oncontextmenu={onEditorContextMenu}
	onwheel={onEditorWheel}
	onpointerdown={onEditorPointerDown}
	onpointermove={onEditorPointerMove}
	onpointerup={onEditorPointerUp}
>
	<button
		class="reset-view"
		onclick={resetView}
		title="Reset view"
		><svg
			xmlns="http://www.w3.org/2000/svg"
			width="24"
			height="24"
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			stroke-width="2"
			stroke-linecap="round"
			stroke-linejoin="round"
			><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path
				d="M16 21h3a2 2 0 0 0 2-2v-3"
			/></svg
		></button
	>
	<div class="menu-area">
		<button
			class="menu-button"
			bind:this={state.menuButtonEl}
			onclick={e => (state.menuOpen = !state.menuOpen)}
			title="Open menu"
			><svg
				xmlns="http://www.w3.org/2000/svg"
				width="24"
				height="24"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				class="menu-icon"><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></svg
			></button
		>
		{#if state.menuOpen}
			<div
				class="menu"
				role="menu"
				bind:this={state.menuEl}
			>
				<button
					role="menuitem"
					onclick={async () => {
						if (confirm('Are you sure you want to delete everything.')) {
							state.gates = [];
							state.wires = [];
							state.inputOverrides = new Map();
						}
					}}>Clear</button
				>
				<button
					role="menuitem"
					onclick={async e => {
						await loadFromFile();
						state.menuOpen = false;
					}}>Load</button
				>
				<button
					role="menuitem"
					onclick={() => {
						state.suppressGlobalClose = true;
						handleSaveMenuItem();
					}}>Save</button
				>
			</div>
		{/if}
	</div>
	<Canvas
		bind:svgElement={state.svgEl}
		{portOffset}
		{colorForVal}
		gates={state.gates}
		wires={state.wires}
		viewX={state.viewX}
		viewY={state.viewY}
		scale={state.scale}
		connecting={state.connecting}
		gateValues={state.gateValues}
	/>

	<div
		bind:this={state.gateLayerEl}
		class="gate-layer"
		style="width:100%; height:100%; pointer-events:auto; z-index:5; transform: translate(var(--viewx,0px), var(--viewy,0px)) scale(var(--scale,1)); transform-origin: 0 0;"
	>
		<GateLayer
			gates={state.gates}
			wires={state.wires}
			gateValues={state.gateValues}
			selectedIds={state.selectedIds}
			{onGateDragStart}
			onPortClick={handleGatePortClick}
			onBodyClick={handleGateBodyClick}
			onPortDown={handleGatePortDown}
			isSelecting={state.isSelecting}
			selectStartSvg={state.selectStartSvg}
			selectCurrentSvg={state.selectCurrentSvg}
		/>
	</div>
</div>
