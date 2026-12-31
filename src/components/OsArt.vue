<script setup lang="ts">
import { computed } from 'vue';

/**
 * The company's software, drawn as a home screen from its own numbers. The system level changes
 * what the screen says it runs; the ecosystem level fills the app grid with outside developers' apps.
 */
const props = defineProps<{ os: number; ecosystem: number; name: string }>();

const SYSTEMS = ['Licensed system', 'Custom interface', 'Own services', 'Own operating system'];
const system = computed(() => SYSTEMS[Math.max(0, Math.min(SYSTEMS.length - 1, props.os))]);

/** Sixteen app slots: four that ship with the phone, then four more for each ecosystem level. */
const apps = computed(() => {
    const filled = 4 + 4 * Math.max(0, Math.min(3, props.ecosystem));
    return Array.from({ length: 16 }, (_, i) => ({
        x: 46 + (i % 4) * 29,
        y: 128 + Math.floor(i / 4) * 34,
        on: i < filled,
        own: i < 4
    }));
});
</script>

<template>
    <svg
        class="phone-art"
        viewBox="0 0 200 380"
        role="img"
        :aria-label="`Your software: ${system}, ecosystem level ${ecosystem} of 3`"
    >
        <defs>
            <linearGradient id="os-screen" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" :stop-color="os ? '#1b64be' : '#3a4656'" />
                <stop offset="1" :stop-color="os ? '#0e2742' : '#1c2531'" />
            </linearGradient>
        </defs>
        <!-- side buttons -->
        <rect x="24" y="96" width="4" height="34" rx="2" fill="#3a4656" />
        <rect x="172" y="110" width="4" height="54" rx="2" fill="#3a4656" />
        <!-- body and screen -->
        <rect x="28" y="10" width="144" height="360" rx="26" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
        <rect x="36" y="18" width="128" height="344" rx="19" fill="url(#os-screen)" />
        <rect x="80" y="26" width="40" height="9" rx="4.5" fill="#0a121c" />
        <!-- what the phone runs -->
        <text x="100" y="72" text-anchor="middle" class="pa-small">{{ name }}</text>
        <text x="100" y="96" text-anchor="middle" class="pa-value">{{ system }}</text>
        <text x="100" y="113" text-anchor="middle" class="pa-small">System level {{ os }} of 3</text>
        <!-- the app grid: the phone's own apps, then outside developers' -->
        <rect
            v-for="(a, i) in apps"
            :key="i"
            :x="a.x"
            :y="a.y"
            width="21"
            height="21"
            rx="6"
            :fill="a.on ? (a.own ? '#ffffff' : '#8fc1ff') : 'none'"
            :fill-opacity="a.on ? (a.own ? 0.92 : 0.85) : 0"
            :stroke="a.on ? 'none' : 'rgba(255,255,255,0.28)'"
            stroke-dasharray="3 3"
        />
        <text x="42" y="290" class="pa-label">Apps</text>
        <text x="158" y="290" text-anchor="end" class="pa-value">
            {{ 4 + 4 * Math.max(0, Math.min(3, ecosystem)) }} of 16
        </text>
        <text x="42" y="316" class="pa-label">Ecosystem</text>
        <text x="158" y="316" text-anchor="end" class="pa-value">{{ ecosystem }} of 3</text>
        <rect x="76" y="346" width="48" height="4" rx="2" fill="rgba(255,255,255,0.55)" />
    </svg>
</template>
