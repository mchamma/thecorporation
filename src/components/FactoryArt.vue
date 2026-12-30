<script setup lang="ts">
import { computed } from 'vue';

/**
 * Operations in one region as a plant in side view: one bay per production line (dashed where there is
 * room for another), a lit window for each shift running, smoke when anything runs and a truck at the
 * dock when the region ships or receives phones.
 */
const props = defineProps<{ factories: number; lines: number; slots: number; shifts: number; trucks: boolean }>();
const MAX_BAYS = 6;
const bays = computed(() => {
    const total = Math.max(1, Math.min(MAX_BAYS, props.slots));
    const built = Math.min(total, props.lines);
    return Array.from({ length: total }, (_, i) => i < built);
});
const bayWidth = computed(() => 168 / bays.value.length);
const running = computed(() => props.factories > 0 && props.lines > 0 && props.shifts > 0);
</script>

<template>
    <svg
        class="dept-art"
        viewBox="0 0 240 230"
        role="img"
        :aria-label="`Factory: ${factories} ${factories === 1 ? 'plant' : 'plants'}, ${lines} lines, ${shifts} shifts`"
    >
        <template v-if="factories > 0">
            <!-- chimney and smoke -->
            <rect x="186" y="50" width="16" height="70" fill="#2a3441" stroke="#4a586b" stroke-width="2" />
            <g v-if="running" fill="#9aa5b1">
                <circle cx="196" cy="38" r="7" opacity="0.55" />
                <circle cx="206" cy="24" r="9" opacity="0.4" />
                <circle cx="220" cy="10" r="10" opacity="0.25" />
            </g>
            <!-- saw-tooth roof, one tooth per bay -->
            <path
                v-for="(built, i) in bays"
                :key="'r' + i"
                :d="`M${14 + i * bayWidth} 120 v-22 l${bayWidth} -18 v40 z`"
                :fill="built ? '#2a3441' : 'none'"
                stroke="#4a586b"
                stroke-width="2"
                :stroke-dasharray="built ? '' : '4 4'"
            />
            <!-- hall -->
            <rect x="14" y="120" width="196" height="82" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
            <!-- shift windows: three, lit for each shift running -->
            <rect
                v-for="i in 3"
                :key="'w' + i"
                :x="22 + (i - 1) * 22"
                y="128"
                width="16"
                height="12"
                rx="2"
                :fill="i <= shifts && lines > 0 ? '#f2c14e' : '#0a121c'"
            />
            <!-- bays: a door per line, dashed where a line could still be added -->
            <rect
                v-for="(built, i) in bays"
                :key="'b' + i"
                :x="20 + i * bayWidth"
                y="152"
                :width="bayWidth - 8"
                height="50"
                rx="2"
                :fill="built ? '#338ced' : 'none'"
                :opacity="built ? (running ? 1 : 0.4) : 1"
                stroke="#4a586b"
                stroke-width="1.5"
                :stroke-dasharray="built ? '' : '4 4'"
            />
            <text v-if="factories > 1" x="200" y="140" text-anchor="end" class="da-title">×{{ factories }}</text>
            <!-- truck at the dock -->
            <g v-if="trucks" transform="translate(196, 180)">
                <rect x="0" y="0" width="26" height="18" rx="2" fill="#cfe0f5" />
                <rect x="26" y="6" width="12" height="12" rx="2" fill="#9aa5b1" />
                <circle cx="8" cy="20" r="4" fill="#0a121c" stroke="#9aa5b1" stroke-width="1.5" />
                <circle cx="30" cy="20" r="4" fill="#0a121c" stroke="#9aa5b1" stroke-width="1.5" />
            </g>
        </template>
        <!-- an empty plot where no factory stands -->
        <template v-else>
            <rect
                x="30"
                y="120"
                width="180"
                height="82"
                fill="none"
                stroke="#4a586b"
                stroke-width="2"
                stroke-dasharray="6 6"
            />
            <text x="120" y="166" text-anchor="middle" class="da-muted">No factory here</text>
        </template>
        <rect x="6" y="202" width="228" height="2" fill="#3a4656" />
    </svg>
</template>
