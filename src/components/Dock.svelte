<script lang="ts">
	import type {Chip} from '../lib/types';
	import {Trash2} from '@lucide/svelte';
	import Editor from './Editor.svelte';
	import {fade} from 'svelte/transition';
	import {sineIn, sineOut} from 'svelte/easing';

	const {chips, editor}: {chips: Chip[]; editor?: Editor} = $props();
	let hovered = $state(false);
</script>

<div
	id="dock"
	onmouseenter={() => (hovered = true)}
	onmouseleave={() => (hovered = false)}
	onmouseup={() => {
		if (editor?.isMoving()) editor.deleteSelected();
	}}
>
	{#if editor?.isMoving() && hovered}
		<div id="trash" in:fade={{duration: 200, easing: sineIn}} out:fade={{duration: 200, easing: sineOut}}>
			<Trash2></Trash2>
		</div>
	{:else}
		<div in:fade={{duration: 200, easing: sineIn}} out:fade={{duration: 200, easing: sineOut}}>
			{#each chips as chip}
				<button
					draggable="true"
					onclick={() => editor?.addChip(chip)}
					ondragstart={ev => {
						ev.dataTransfer?.setData('application/x-chip', chip.name);
						ev.dataTransfer!.effectAllowed = 'copy';
					}}><div style:padding="0px 12px">{chip.name}</div></button
				>
			{/each}
		</div>
	{/if}
</div>

<style>
	#dock {
		position: absolute;
		height: 50px;
		left: 0;
		right: 0;
		bottom: 0;
		z-index: 10;
		border-top-left-radius: 20px;
		border-top-right-radius: 20px;
		border-top: 1px solid #222;
		box-sizing: border-box;
		background-color: #06060a;
		display: flex;
		justify-content: center;
	}
	#dock > div {
		height: 30px;
		display: flex;
		gap: 8px;
		padding: 10px 12px;
	}
	#dock button {
		padding: 0;
		background: #121217;
		color: #e6e6e6;
		border: 1px solid #333;
		border-radius: 6px;
		cursor: move;
	}
	#dock button:hover {
		background: #202029;
	}
	#trash {
		position: absolute;
		align-self: center;
	}
</style>
