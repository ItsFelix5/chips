<script lang="ts">
	import type {GateType} from '../lib/types';
	const {add}: {add: (g: GateType) => void} = $props();

	const gateTypes: GateType[] = ['INPUT', 'OUTPUT', 'AND', 'OR', 'NOT', 'ADDER'];
</script>

<div class="palette">
	{#each gateTypes as g}
		<button
			draggable="true"
			onclick={() => add(g)}
			ondragstart={ev => {
				ev.dataTransfer?.setData('application/x-gate-type', g);
				ev.dataTransfer!.effectAllowed = 'copy';
			}}>{g}</button>
	{/each}
</div>