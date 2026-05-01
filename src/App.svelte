<script lang="ts">
	import {Plus, X, Menu} from '@lucide/svelte';
	import Editor from './components/Editor.svelte';
	import {type State, type Chip, builtinChips, type SerializedState, type ChipInstance} from './lib/types';
	import {onMount} from 'svelte';
	import Dock from './components/Dock.svelte';
	import {derived, get, writable} from 'svelte/store';
	import {getPort} from './lib/util';
	import Background from './components/Background.svelte';

	let chips: Chip[] = $state(builtinChips);
	let tabs: State[] = $state([]);
	let selected = $state(0);
	let menuOpen = $state(false);
	let editor: Editor | undefined = $state();

	onMount(() => {
		tabs = JSON.parse(localStorage.getItem('state') || '[]').map((tab: SerializedState) => {
			const chipInstances = tab.chips.map(chip => {
				const instance: ChipInstance = {
					...chip,
					ports: chip.ports.map(port => {
						const template = chips.find(c => c.name == chip.name)!;
						return {
							...port,
							in: template.ports.find(p => p.name == port.name)!.in,
							connectedTo: writable(port.connectedTo ? port.connectedTo : null),
							getConnected: () => null,
							value: writable(port.value),
							get: template.ports.find(p => p.name == port.name)!.get,
						};
					}),
				};
				return instance;
			});

			chipInstances.forEach(instance => {
				instance.ports.forEach(p => {
					p.getConnected = () => {
						const port = get(p.connectedTo);
						return port ? chipInstances.find(c => c.id == port.chip)!.ports.find(p => p.name == port.name) || null : null;
					};
					if (instance.name != 'INPUT')
						p.value = p.in
							? derived(p.connectedTo, (portRef, set) => {
									if (portRef) return getPort(chipInstances, portRef).value.subscribe(set);
									set(false);
								})
							: derived(
									instance.ports.filter(port => port.in).map(port => port.value),
									inputs => p.get!(inputs)
								);
				});
			});

			return {
				...tab,
				chips: chipInstances,
			};
		});
		selected = parseInt(localStorage.getItem('selected') || '0');
	});
	function save() {
		localStorage.setItem(
			'state',
			JSON.stringify(
				tabs.map(tab => ({
					...tab,
					chips: tab.chips.map(chip => ({
						...chip,
						ports: chip.ports.map(port => ({
							name: port.name,
							chip: port.chip,
							value: chip.name == 'INPUT' ? get(port.value) : undefined,
							connectedTo: get(port.connectedTo),
						})),
					})),
				})) as SerializedState[]
			)
		);
		localStorage.setItem('selected', selected.toString());
	}
	setInterval(save, 10000);
	import.meta.hot?.on('vite:beforeUpdate', save);
</script>

<svelte:window oncontextmenu={e => e.preventDefault()} onbeforeunload={save} />

<div class="tabs">
	<button onclick={() => (menuOpen = !menuOpen)} style:border-top={menuOpen ? '3px solid #eaeaea' : 'none'} style:border-right="#444 1px solid"
		><Menu /></button
	>
	{#each tabs as tab, i}
		<button
			onclick={() => (selected = i)}
			style:border-top={selected == i ? '3px solid #eaeaea' : 'none'}
			style:background-color={selected == i ? '#000' : null}
			style:border-right="#444 1px solid"
		>
			{tab.name}
			<X
				onclick={e => {
					e.stopPropagation();
					tabs.splice(i, 1);
					if (selected >= i) selected = Math.max(0, selected - 1);
				}}
				style="margin-left:0.5rem;"
			/>
		</button>
	{/each}
	<button
		onclick={() => {
			tabs.push({x: 0, y: 0, scale: 1, name: prompt('name?') || 'Untitled', chips: []});
			selected = tabs.length - 1;
		}}
	>
		<Plus />
	</button>
</div>

{#if menuOpen}
	<div class="menu">
		<button
			onclick={() => {
				tabs[selected].chips = [];
				tabs[selected].x = 0;
				tabs[selected].y = 0;
				tabs[selected].scale = 1;
				menuOpen = false;
			}}>Clear</button
		>
		<button
			onclick={() => {
				menuOpen = false;
				if (!confirm('Are you sure you want to load? Unsaved changes will be lost.')) return;
			}}>Load</button
		>
		<button
			onclick={() => {
				menuOpen = false;
			}}>Save</button
		>
	</div>
{/if}

<div style:height="100%" onclick={() => (menuOpen = false)}>
	{#if tabs.length > 0}
		<Editor bind:this={editor} bind:tab={tabs[selected]} {chips}></Editor>

		<Dock {chips} editor={editor!} />
	{/if}
</div>
<Background tab={tabs[selected]} />

<style>
	:global(body) {
		font-family: system-ui, Avenir, Helvetica, Arial, sans-serif;
		margin: 0;
		height: 100vh;
		background: linear-gradient(#081018, #071018);
		overflow: hidden;
		user-select: none;
		color: #eaeaea;
	}

	:global(button) {
		color: #eaeaea;
		cursor: pointer;
	}

	.tabs {
		position: relative;
		height: 40px;
		border-bottom: 1px solid #222;
		background-color: #0b0b0c;
		display: flex;
		overflow-x: scroll;
		z-index: 100;
		box-sizing: border-box;
	}

	.tabs > button {
		color: #fff;
		background: none;
		border: none;
		padding: 0 1rem 0 1rem;
		display: flex;
		align-items: center;
	}
	.menu {
		position: absolute;
		left: 12px;
		top: 50px;
		z-index: 10000;
		padding: 10px;
		background: #121217;
		border: 1px solid #222;
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.08);
		border-radius: 6px;
		display: flex;
		flex-direction: column;
		width: fit-content;
	}
	.menu button {
		padding: 8px 12px;
		background: transparent;
		border: none;
		text-align: left;
		width: 100%;
	}
	.menu button:hover {
		background: rgba(0, 0, 0, 0.04);
	}
</style>
