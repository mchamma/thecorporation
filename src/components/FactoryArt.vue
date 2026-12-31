<script setup lang="ts">
import { computed } from 'vue';

/**
 * Operations in one region as a plant in side view. The picture is one factory, the one being filled:
 * a bay per line it can hold (blue when built, dashed where there is room), a lit window for each
 * shift running, smoke when anything runs and a truck at the dock when the region ships or receives
 * phones. Other factories are counted on the wall and the caption gives the region's totals, so it
 * stays true at any size.
 *
 * What is not there yet is drawn too: striped for something under construction, faint for what the
 * action on screen would add.
 */
type Coming = '' | 'muted' | 'going';
const props = withDefaults(
    defineProps<{
        factories: number;
        lines: number;
        /** Lines one factory holds, and how many a new one comes with. */
        perFactory: number;
        included: number;
        shifts: number;
        maxShifts: number;
        trucks: boolean;
        /** One more line, one more factory, one more shift: on its way or only considered. */
        line?: Coming;
        factory?: Coming;
        shift?: boolean;
    }>(),
    { line: '', factory: '', shift: false }
);
const slots = computed(() => props.factories * props.perFactory);
/** No factory yet, but one is coming or considered: drawn as a ghost. */
const ghost = computed(() => props.factories === 0 && !!props.factory);
/**
 * The bays stand for every line the region's factories can hold, so 6 of 8 lines fills three of the
 * four. Each bay is how full it is (0 to 1) and how much more is coming, read left to right.
 */
const bays = computed(() => {
    const per = Math.max(1, props.perFactory);
    // Bays one line fills: a whole bay with one factory, half a bay with two.
    const unit = ghost.value ? 1 : per / Math.max(1, slots.value);
    const built = ghost.value ? 0 : Math.min(per, props.lines * unit);
    const more = ghost.value ? props.included : props.line && props.lines < slots.value ? unit : 0;
    const part = (upTo: number, i: number) => Math.max(0, Math.min(1, upTo - i));
    return Array.from({ length: per }, (_, i) => ({
        built: part(built, i),
        coming: part(built + more, i) - part(built, i)
    }));
});
/** How what is coming is drawn: striped while it is being built, faint while only considered. */
const comingKind = computed<Coming>(() => (ghost.value ? props.factory : props.line));
const bayWidth = computed(() => 168 / bays.value.length);
const running = computed(() => props.factories > 0 && props.lines > 0 && props.shifts > 0);
const caption = computed(() => {
    if (ghost.value) return props.factory === 'going' ? 'Factory under construction' : 'A new factory';
    if (!props.factories) return '';
    return `${props.lines} of ${slots.value} lines · ${props.shifts} of ${props.maxShifts} shifts`;
});
</script>

<template>
    <svg
        class="dept-art"
        viewBox="0 0 240 230"
        role="img"
        :aria-label="`Factory: ${factories} ${factories === 1 ? 'plant' : 'plants'}, ${lines} of ${slots} lines, ${shifts} of ${maxShifts} shifts`"
    >
        <defs>
            <pattern id="fa-stripes" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
                <rect width="8" height="8" fill="#338ced" opacity="0.25" />
                <rect width="4" height="8" fill="#338ced" />
            </pattern>
        </defs>
        <g v-if="factories > 0 || ghost" :opacity="ghost ? 0.55 : 1">
            <!-- chimney and smoke -->
            <rect x="186" y="50" width="16" height="70" fill="#2a3441" stroke="#4a586b" stroke-width="2" />
            <g v-if="running" fill="#9aa5b1">
                <circle cx="196" cy="38" r="7" opacity="0.55" />
                <circle cx="206" cy="24" r="9" opacity="0.4" />
                <circle cx="220" cy="10" r="10" opacity="0.25" />
            </g>
            <!-- saw-tooth roof, one tooth per bay -->
            <path
                v-for="(b, i) in bays"
                :key="'r' + i"
                :d="`M${14 + i * bayWidth} 120 v-22 l${bayWidth} -18 v40 z`"
                :fill="b.built > 0 ? '#2a3441' : 'none'"
                stroke="#4a586b"
                stroke-width="2"
                :stroke-dasharray="b.built > 0 ? '' : '4 4'"
            />
            <!-- hall -->
            <rect
                x="14"
                y="120"
                width="196"
                height="82"
                fill="#1c2531"
                stroke="#4a586b"
                stroke-width="2"
                :stroke-dasharray="ghost ? '6 6' : ''"
            />
            <!-- shift windows: lit for each shift running, faint for the one that would be added -->
            <rect
                v-for="i in maxShifts"
                :key="'w' + i"
                :x="22 + (i - 1) * 22"
                y="128"
                width="16"
                height="12"
                rx="2"
                :fill="lines > 0 && (i <= shifts || (shift && i === shifts + 1)) ? '#f2c14e' : '#0a121c'"
                :opacity="i > shifts && shift && i === shifts + 1 ? 0.35 : 1"
            />
            <!-- bays: filled as far as the lines built, striped for one being built, faint for one considered -->
            <g v-for="(b, i) in bays" :key="'b' + i">
                <rect
                    v-if="b.built > 0"
                    :x="20 + i * bayWidth"
                    y="152"
                    :width="(bayWidth - 8) * b.built"
                    height="50"
                    rx="2"
                    fill="#338ced"
                    :opacity="running ? 1 : 0.4"
                />
                <rect
                    v-if="b.coming > 0"
                    :x="20 + i * bayWidth + (bayWidth - 8) * b.built"
                    y="152"
                    :width="(bayWidth - 8) * b.coming"
                    height="50"
                    rx="2"
                    :fill="comingKind === 'going' ? 'url(#fa-stripes)' : '#338ced'"
                    :opacity="comingKind === 'going' ? 1 : 0.3"
                />
                <rect
                    :x="20 + i * bayWidth"
                    y="152"
                    :width="bayWidth - 8"
                    height="50"
                    rx="2"
                    fill="none"
                    stroke="#4a586b"
                    stroke-width="1.5"
                    :stroke-dasharray="b.built >= 1 ? '' : '4 4'"
                />
            </g>
            <!-- the other factories -->
            <text v-if="factories > 1 || (factories && factory)" x="200" y="140" text-anchor="end" class="da-title">
                ×{{ factories }}
                <tspan v-if="factory" class="da-coming" :class="factory">
                    +1{{ factory === 'going' ? ' building' : '' }}
                </tspan>
            </text>
            <!-- truck at the dock -->
            <g v-if="trucks" transform="translate(196, 180)">
                <rect x="0" y="0" width="26" height="18" rx="2" fill="#cfe0f5" />
                <rect x="26" y="6" width="12" height="12" rx="2" fill="#9aa5b1" />
                <circle cx="8" cy="20" r="4" fill="#0a121c" stroke="#9aa5b1" stroke-width="1.5" />
                <circle cx="30" cy="20" r="4" fill="#0a121c" stroke="#9aa5b1" stroke-width="1.5" />
            </g>
        </g>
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
        <text v-if="caption" x="120" y="222" text-anchor="middle" class="da-muted">{{ caption }}</text>
    </svg>
</template>
