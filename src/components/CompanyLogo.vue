<script setup lang="ts">
import { computed } from 'vue';

/**
 * The player's company mark: the first letter of the company's name on a rounded badge in its colour.
 * The map draws the same mark itself (see `drawLogo` in rendering/worldMap.ts), so change both together.
 */
const props = withDefaults(defineProps<{ name: string; size?: number; color?: string }>(), {
    size: 18,
    color: '#338ced'
});
const letter = computed(() => (props.name.match(/[\p{L}\p{N}]/u)?.[0] ?? 'C').toUpperCase());
</script>

<template>
    <svg
        class="company-logo"
        :width="size"
        :height="size"
        viewBox="-10 -10 20 20"
        role="img"
        :aria-label="`${name} logo`"
    >
        <rect x="-9" y="-9" width="18" height="18" rx="5" :fill="color" stroke="#fff" stroke-width="1.5" />
        <text y="4.5" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">{{ letter }}</text>
    </svg>
</template>
