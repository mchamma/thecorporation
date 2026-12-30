<script setup lang="ts">
/** The company's current phone, drawn from its own numbers: generation, appeal, age and life-cycle phase. */
const props = defineProps<{ generation: number; appeal: number; age: number; phase: string; name: string }>();
const bar = () => Math.max(4, Math.min(100, props.appeal)) * 1.16;
</script>

<template>
    <svg
        class="phone-art"
        viewBox="0 0 200 380"
        role="img"
        :aria-label="`Your phone: generation ${generation}, appeal ${appeal}, ${age} months old`"
    >
        <defs>
            <linearGradient id="phone-screen" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stop-color="#1b64be" />
                <stop offset="1" stop-color="#0e2742" />
            </linearGradient>
        </defs>
        <!-- side buttons -->
        <rect x="24" y="96" width="4" height="34" rx="2" fill="#3a4656" />
        <rect x="172" y="110" width="4" height="54" rx="2" fill="#3a4656" />
        <!-- body and screen -->
        <rect x="28" y="10" width="144" height="360" rx="26" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
        <rect x="36" y="18" width="128" height="344" rx="19" fill="url(#phone-screen)" />
        <rect x="80" y="26" width="40" height="9" rx="4.5" fill="#0a121c" />
        <!-- what is on the screen -->
        <text x="100" y="92" text-anchor="middle" class="pa-small">{{ name }}</text>
        <text x="100" y="150" text-anchor="middle" class="pa-gen">G{{ generation }}</text>
        <text x="100" y="176" text-anchor="middle" class="pa-small">Generation {{ generation }}</text>
        <text x="42" y="232" class="pa-label">Appeal</text>
        <text x="158" y="232" text-anchor="end" class="pa-value">{{ appeal }}</text>
        <rect x="42" y="240" width="116" height="6" rx="3" fill="rgba(255,255,255,0.18)" />
        <rect x="42" y="240" :width="bar()" height="6" rx="3" fill="#ffffff" />
        <text x="42" y="280" class="pa-label">Age</text>
        <text x="158" y="280" text-anchor="end" class="pa-value">{{ age }} mo</text>
        <text x="42" y="308" class="pa-label">Phase</text>
        <text x="158" y="308" text-anchor="end" class="pa-value">{{ phase }}</text>
        <rect x="76" y="346" width="48" height="4" rx="2" fill="rgba(255,255,255,0.55)" />
    </svg>
</template>
