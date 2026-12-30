<script setup lang="ts">
import { computed } from 'vue';
import { RULES } from '../industries/consumer-electronics';

/**
 * A drawn head-and-shoulders portrait for an officer or candidate. The look is worked out from the
 * person's name, so the same person always has the same face; the region sets which skin and hair
 * tones are likely, the way it sets which names are.
 */
const props = defineProps<{ name: string; region?: string }>();

const SKIN: Record<string, string[]> = {
    na: ['#f0c9a8', '#e3b08c', '#c99670', '#8d5a3b', '#b98360', '#f3d3b8'],
    eu: ['#f3d3b8', '#f0c9a8', '#e3b08c', '#f0c9a8', '#c99670', '#f6dcc6'],
    as: ['#e9c39a', '#d9a878', '#c99670', '#b98360', '#f0cfa8', '#a8744e'],
    sa: ['#d9a878', '#c99670', '#e3b08c', '#b98360', '#8d5a3b', '#f0c9a8'],
    af: ['#8d5a3b', '#6f432a', '#a8744e', '#5a3622', '#b98360', '#7a4a2e']
};
const HAIR: Record<string, string[]> = {
    na: ['#2b2018', '#15110e', '#5a3a22', '#8a5a2b', '#c9a45c', '#8a8f97'],
    eu: ['#5a3a22', '#c9a45c', '#2b2018', '#8a5a2b', '#a34a22', '#8a8f97'],
    as: ['#15110e', '#15110e', '#2b2018', '#15110e', '#3a2a1c', '#8a8f97'],
    sa: ['#15110e', '#2b2018', '#3a2a1c', '#5a3a22', '#15110e', '#8a8f97'],
    af: ['#15110e', '#15110e', '#2b2018', '#15110e', '#3a2a1c', '#8a8f97']
};
/** People drawn with longer hair, listed by name alongside the name pools. */
const LONG = new Set<string>(RULES.officers.longHair);
const SUITS = ['#27344b', '#3a4250', '#1f2a3a', '#2f3a4c', '#3b3340', '#2a3a36'];
const TIES = ['#eb6263', '#338ced', '#f2c14e', '#0aac23', '#8e6fd8', ''];
const BACKS = ['#23364d', '#2c3e3a', '#3a3246', '#40342c', '#2a3441', '#31403f'];

/** A small seeded sequence from the name: the same name always gives the same picks. */
function picks(name: string): () => number {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
    return () => {
        h = (h + 0x6d2b79f5) | 0;
        let t = Math.imul(h ^ (h >>> 15), h | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

const look = computed(() => {
    const next = picks(props.name);
    const from = <T,>(items: T[]) => items[Math.floor(next() * items.length)];
    const region = props.region && SKIN[props.region] ? props.region : 'na';
    return {
        skin: from(SKIN[region]),
        hair: from(HAIR[region]),
        /** 0 short, 1 side parting, 2 shoulder length, 3 tied up, 4 cropped. Which a person wears is set in officers.json. */
        style: from(LONG.has(props.name) ? [2, 2, 2, 3] : [0, 0, 1, 4]),
        suit: from(SUITS),
        tie: LONG.has(props.name) && next() < 0.7 ? '' : from(TIES),
        back: from(BACKS),
        glasses: next() < 0.25
    };
});
</script>

<template>
    <svg class="avatar" viewBox="0 0 64 64" role="img" :aria-label="`Portrait of ${name}`">
        <rect width="64" height="64" :fill="look.back" />
        <!-- long hair falls behind the shoulders -->
        <path
            v-if="look.style === 2"
            d="M15.5 28 q-2 -22 16.5 -22 q18.5 0 16.5 22 v21 q-6 4 -9 0 h-15 q-3 4 -9 0 z"
            :fill="look.hair"
        />
        <!-- suit, shirt and tie -->
        <path d="M5 64 q0 -21 27 -21 q27 0 27 21 z" :fill="look.suit" />
        <path d="M25 43 L32 56 L39 43 z" fill="#e8eef5" />
        <path v-if="look.tie" d="M30.2 45 h3.6 l1.6 9 l-3.4 5 l-3.4 -5 z" :fill="look.tie" />
        <path
            d="M25 43 L20 48 L32 60 z M39 43 L44 48 L32 60 z"
            :fill="look.suit"
            stroke="rgba(0,0,0,0.35)"
            stroke-width="0.8"
        />
        <!-- neck and head -->
        <rect x="27.5" y="34" width="9" height="11" :fill="look.skin" />
        <rect x="27.5" y="38" width="9" height="4" fill="rgba(0,0,0,0.14)" />
        <circle cx="20.6" cy="27" r="2.2" :fill="look.skin" />
        <circle cx="43.4" cy="27" r="2.2" :fill="look.skin" />
        <ellipse cx="32" cy="26" rx="11" ry="12.6" :fill="look.skin" />
        <!-- hair -->
        <circle v-if="look.style === 3" cx="32" cy="9.5" r="5" :fill="look.hair" />
        <path
            v-if="look.style === 1"
            d="M20.5 27 q-2.5 -19 11.5 -19 q14 0 11.5 19 q-2 -9 -7 -10.5 q-8 3.5 -16 10.5 z"
            :fill="look.hair"
        />
        <path
            v-else
            d="M20.8 25.5 q-1.5 -16.5 11.2 -16.5 q12.7 0 11.2 16.5 q-3 -8.5 -11.2 -8.5 q-8.2 0 -11.2 8.5 z"
            :fill="look.hair"
            :opacity="look.style === 4 ? 0.45 : 1"
        />
        <!-- face -->
        <circle cx="27.6" cy="27" r="1.35" fill="#1a1410" />
        <circle cx="36.4" cy="27" r="1.35" fill="#1a1410" />
        <path
            d="M28.6 32.6 q3.4 2.4 6.8 0"
            fill="none"
            stroke="rgba(0,0,0,0.45)"
            stroke-width="1.1"
            stroke-linecap="round"
        />
        <g v-if="look.glasses" fill="none" stroke="#1c2531" stroke-width="1">
            <circle cx="27.6" cy="27" r="3.4" />
            <circle cx="36.4" cy="27" r="3.4" />
            <path d="M31 27 h2" />
        </g>
    </svg>
</template>
