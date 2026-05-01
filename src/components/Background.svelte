<script lang="ts">
    const {
        tab = { x: 0, y: 0, scale: 1 },
    }: { tab: { x: number; y: number; scale: number } } = $props();
</script>

<svg>
    <defs>
        <pattern
            id="smallGrid"
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
        >
            <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="#182033"
                stroke-width="1"
            />
        </pattern>

        <pattern
            id="grid"
            width="200"
            height="200"
            patternUnits="userSpaceOnUse"
            patternTransform={`translate(${tab.x} ${tab.y}) scale(${tab.scale})`}
        >
            <rect width="100%" height="100%" fill="url(#smallGrid)" />
            <path
                d="M 200 0 L 0 0 0 200"
                fill="none"
                stroke="#182033"
                stroke-width="2"
            />
        </pattern>
    </defs>

    <rect width="100%" height="100%" fill="url(#grid)" />
</svg>

<style>
    svg {
        position: absolute;
        top: 0;
        width: 100%;
        height: 100%;
        z-index: -1;
    }
</style>
