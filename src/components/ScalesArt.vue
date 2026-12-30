<script setup lang="ts">
import { computed } from 'vue';

/**
 * Governance as a pair of scales: scrutiny sits in the left pan, so the beam tips further the higher
 * the worst meter climbs, and the weight takes that meter's colour.
 */
const props = defineProps<{ value: number; band: number }>();
const BAND_COLORS = ['#338ced', '#d9a514', '#e8772e', '#eb6263'];
const color = computed(() => BAND_COLORS[Math.max(0, Math.min(3, props.band))]);
/** Degrees the beam tips towards the scrutiny pan: level at 0, 16° at 100. */
const tilt = computed(() => -(Math.max(0, Math.min(100, props.value)) / 100) * 16);
const rad = computed(() => (tilt.value * Math.PI) / 180);
const ARM = 78;
const left = computed(() => ({ x: 120 - ARM * Math.cos(rad.value), y: 62 - ARM * Math.sin(rad.value) }));
const right = computed(() => ({ x: 120 + ARM * Math.cos(rad.value), y: 62 + ARM * Math.sin(rad.value) }));
/** The weight grows with the meter. */
const weight = computed(() => 8 + (Math.max(0, Math.min(100, props.value)) / 100) * 14);
</script>

<template>
    <svg
        class="dept-art"
        viewBox="0 0 240 230"
        role="img"
        :aria-label="`Scales: highest scrutiny ${Math.round(value)}`"
    >
        <!-- stand -->
        <rect x="116" y="56" width="8" height="140" fill="#3a4656" />
        <rect x="84" y="196" width="72" height="10" rx="4" fill="#3a4656" />
        <circle cx="120" cy="52" r="9" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
        <!-- beam -->
        <line
            :x1="left.x"
            :y1="left.y"
            :x2="right.x"
            :y2="right.y"
            stroke="#9aa5b1"
            stroke-width="5"
            stroke-linecap="round"
        />
        <circle cx="120" cy="62" r="5" fill="#cfe0f5" />
        <!-- scrutiny pan -->
        <g :transform="`translate(${left.x}, ${left.y})`">
            <path d="M0 0 L-24 58 M0 0 L24 58" stroke="#4a586b" stroke-width="1.5" fill="none" />
            <path d="M-30 58 h60 a30 16 0 0 1 -60 0 z" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
            <circle cx="0" :cy="58 - weight" :r="weight" :fill="color" />
        </g>
        <!-- the other pan: your controls -->
        <g :transform="`translate(${right.x}, ${right.y})`">
            <path d="M0 0 L-24 58 M0 0 L24 58" stroke="#4a586b" stroke-width="1.5" fill="none" />
            <path d="M-30 58 h60 a30 16 0 0 1 -60 0 z" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
            <rect x="-12" y="44" width="24" height="14" rx="2" fill="#cfe0f5" opacity="0.85" />
        </g>
    </svg>
</template>
