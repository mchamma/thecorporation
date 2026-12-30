<script setup lang="ts">
import { computed } from 'vue';

/**
 * Marketing in one region as its team in a meeting room: people in suits around a conference table,
 * one seat filled for every five on the team (empty chairs for the rest, the CMO in the middle), and a wall screen charting
 * the region's awareness and reach.
 */
const props = defineProps<{ awareness: number; reach: number; people: number; chief?: boolean }>();
const clamp = (v: number) => Math.max(0, Math.min(1, v));

interface Seat {
    x: number;
    suit: string;
    skin: string;
    hair: string;
    tie: string;
}
/** Far side of the table, facing us. Listed in the order the seats fill. */
const BACK: Seat[] = [
    { x: 120, suit: '#27344b', skin: '#e3b08c', hair: '#2b2018', tie: '#eb6263' },
    { x: 68, suit: '#3a4250', skin: '#b98360', hair: '#15110e', tie: '#338ced' },
    { x: 172, suit: '#1f2a3a', skin: '#f0c9a8', hair: '#8a8f97', tie: '#f2c14e' }
];
/** Near side, backs to us. */
const FRONT: Seat[] = [
    { x: 84, suit: '#2f3a4c', skin: '#c99670', hair: '#3a2a1c', tie: '' },
    { x: 156, suit: '#232d3d', skin: '#e3b08c', hair: '#15110e', tie: '' }
];
/** Seats fill far-middle, near-left, far-left, near-right, far-right. */
const ORDER = ['b0', 'f0', 'b1', 'f1', 'b2'];
const seated = computed(() => {
    const n = props.people > 0 ? Math.min(ORDER.length, Math.max(1, Math.ceil(props.people / 5))) : 0;
    // The CMO chairs the meeting from the middle seat, even before there is a team.
    return new Set(ORDER.slice(0, Math.max(n, props.chief ? 1 : 0)));
});
</script>

<template>
    <svg
        class="dept-art"
        viewBox="0 0 240 230"
        role="img"
        :aria-label="`Marketing meeting: ${people} people on the team, awareness ${Math.round(awareness * 100)}%, reach ${Math.round(reach * 100)}%`"
    >
        <!-- wall screen: awareness and reach -->
        <rect x="58" y="6" width="124" height="66" rx="5" fill="#1c2531" stroke="#4a586b" stroke-width="2" />
        <rect x="64" y="12" width="112" height="54" rx="2" fill="#0e2742" />
        <text x="70" y="27" class="da-tiny">Awareness</text>
        <rect x="70" y="31" width="100" height="6" rx="3" fill="rgba(255,255,255,0.16)" />
        <rect x="70" y="31" :width="Math.max(2, 100 * clamp(awareness))" height="6" rx="3" fill="#338ced" />
        <text x="70" y="50" class="da-tiny">Reach</text>
        <rect x="70" y="54" width="100" height="6" rx="3" fill="rgba(255,255,255,0.16)" />
        <rect x="70" y="54" :width="Math.max(2, 100 * clamp(reach))" height="6" rx="3" fill="#f2c14e" />

        <!-- far side of the table: chairs, and the people in them -->
        <g v-for="(s, i) in BACK" :key="'b' + i" :transform="`translate(${s.x}, 88)`">
            <rect x="-17" y="4" width="34" height="48" rx="7" fill="#1c2531" stroke="#4a586b" stroke-width="1.5" />
            <g v-if="seated.has('b' + i)">
                <path d="M-21 52 q0 -26 21 -26 q21 0 21 26 z" :fill="s.suit" />
                <path d="M-6 26 L0 40 L6 26 z" fill="#e8eef5" />
                <path d="M-2 28 h4 l2 12 l-4 5 l-4 -5 z" :fill="s.tie" />
                <path
                    d="M-6 26 L-11 31 L0 44 z M6 26 L11 31 L0 44 z"
                    :fill="s.suit"
                    stroke="rgba(0,0,0,0.35)"
                    stroke-width="0.8"
                />
                <rect x="-3.5" y="18" width="7" height="9" :fill="s.skin" />
                <circle cx="0" cy="11" r="10" :fill="s.skin" />
                <path d="M-10 10 a10 10 0 0 1 20 0 q-10 -7 -20 0 z" :fill="s.hair" />
            </g>
        </g>

        <!-- the table, with what a meeting leaves on it -->
        <ellipse cx="120" cy="160" rx="100" ry="27" fill="#3d3027" stroke="#6b5646" stroke-width="2" />
        <ellipse cx="120" cy="157" rx="92" ry="22" fill="#4a3b30" />
        <g v-if="seated.size">
            <path d="M104 148 l22 -2 l3 12 l-22 2 z" fill="#e8eef5" opacity="0.9" />
            <rect
                x="134"
                y="152"
                width="9"
                height="16"
                rx="2"
                fill="#0a121c"
                stroke="#9aa5b1"
                stroke-width="0.8"
                transform="rotate(-18 138 160)"
            />
            <circle cx="78" cy="158" r="4.5" fill="#e8eef5" />
            <circle cx="78" cy="158" r="2.8" fill="#5a3a22" />
            <circle cx="170" cy="162" r="4.5" fill="#e8eef5" />
            <circle cx="170" cy="162" r="2.8" fill="#5a3a22" />
        </g>

        <!-- near side: backs of heads and chairs -->
        <g v-for="(s, i) in FRONT" :key="'f' + i" :transform="`translate(${s.x}, 172)`">
            <g v-if="seated.has('f' + i)">
                <path d="M-23 50 q0 -28 23 -28 q23 0 23 28 z" :fill="s.suit" />
                <rect x="-4" y="14" width="8" height="10" :fill="s.skin" />
                <circle cx="0" cy="8" r="11" :fill="s.hair" />
            </g>
            <rect x="-19" y="30" width="38" height="30" rx="7" fill="#1c2531" stroke="#4a586b" stroke-width="1.5" />
        </g>
    </svg>
</template>
