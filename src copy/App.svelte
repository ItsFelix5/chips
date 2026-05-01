<script lang="ts">
	import Editor from './components/Editor.svelte';
	import Palette from './components/Palette.svelte';
	import type {State} from './lib/types';
	let editorRef: Editor;
</script>

<Palette add={e => editorRef?.addGate(e)} />
<Editor bind:this={editorRef} />
