import { vitePreprocess } from '@sveltejs/vite-plugin-svelte'

/** @type {import("@sveltejs/vite-plugin-svelte").SvelteConfig} */
export default {
  preprocess: vitePreprocess(),
  onwarn: (warning, handler) => {
    // ignore a11y warnings for now
    if (warning.code.startsWith('a11y-')) return
    handler(warning)
  }
}
