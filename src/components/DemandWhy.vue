<script setup lang="ts">
import { computed, ref } from 'vue';
import { demandFrom } from '../engine/market';
import type { DemandDrivers } from '../engine/types';
import { useGameStore } from '../stores/game';
import { num, pct } from '../utils/format';

/** Why demand in a region is what it is, and what moved it: each driver's value and what its change was worth. */
const props = defineProps<{ regionId: string }>();
const game = useGameStore();

const SPANS = [
    { months: 1, name: 'Last month' },
    { months: 6, name: '6 months' },
    { months: 12, name: '1 year' }
];
const span = ref(1);

const points = computed(() => (game.state?.history ?? []).filter((h) => h.regions[props.regionId]?.drivers));
const now = computed<DemandDrivers | null>(() => points.value.at(-1)?.regions[props.regionId].drivers ?? null);
/** The month compared against: as far back as asked, or the first month on record. */
const beforeIndex = computed(() => Math.max(0, points.value.length - 1 - span.value));
const before = computed<DemandDrivers | null>(() =>
    points.value.length > 1 ? (points.value[beforeIndex.value].regions[props.regionId].drivers ?? null) : null
);
const monthsBack = computed(() => points.value.length - 1 - beforeIndex.value);

interface Row {
    key: string;
    label: string;
    value: string;
    was: string;
    effect: number;
}

const demandNow = computed(() => (now.value ? demandFrom(now.value) : 0));
const demandBefore = computed(() => (before.value ? demandFrom(before.value) : 0));

/** What one driver's change was worth: demand now, against demand now with that driver put back. */
function worth(swap: Partial<DemandDrivers>): number {
    if (!now.value) return 0;
    return demandNow.value - demandFrom({ ...now.value, ...swap });
}

const rows = computed<Row[]>(() => {
    const n = now.value;
    if (!n) return [];
    const b = before.value ?? n;
    const points100 = (v: number) => (v * 100).toFixed(0);
    const rivalText = (d: DemandDrivers) =>
        d.rivalOffers.length ? d.rivalOffers.map((r) => `${r.name.split(' ')[0]} $${r.price}`).join(', ') : 'none here';
    const out: Row[] = [
        {
            key: 'market',
            label: 'Buyers in the region',
            value: num(n.market),
            was: num(b.market),
            effect: worth({ market: b.market })
        },
        {
            key: 'awareness',
            label: 'Awareness',
            value: pct(n.awareness),
            was: pct(b.awareness),
            effect: worth({ awareness: b.awareness })
        },
        { key: 'reach', label: 'Reach', value: pct(n.reach), was: pct(b.reach), effect: worth({ reach: b.reach }) },
        {
            key: 'appeal',
            label: 'Phone appeal',
            value: points100(n.appeal),
            was: points100(b.appeal),
            effect: worth({ appeal: b.appeal })
        },
        {
            key: 'price',
            label: `Your price (buyers expect $${n.expected})`,
            value: `$${n.price}`,
            was: `$${b.price}`,
            effect: worth({ priceFactor: b.priceFactor })
        },
        { key: 'rivals', label: 'Rivals', value: rivalText(n), was: rivalText(b), effect: worth({ rivals: b.rivals }) }
    ];
    if (n.loyalty !== 1 || b.loyalty !== 1)
        out.push({
            key: 'loyalty',
            label: 'Loyalty',
            value: `×${n.loyalty.toFixed(2)}`,
            was: `×${b.loyalty.toFixed(2)}`,
            effect: worth({ loyalty: b.loyalty })
        });
    return out;
});

const change = computed(() => demandNow.value - demandBefore.value);
/** The driver that moved demand the most, in the direction demand went. */
const main = computed(() => {
    if (!before.value || Math.abs(change.value) < 1) return null;
    const sign = Math.sign(change.value);
    const sorted = rows.value
        .filter((r) => Math.sign(r.effect) === sign)
        .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect));
    return sorted[0] ?? null;
});
const signed = (v: number) => (Math.abs(v) < 0.5 ? '—' : `${v > 0 ? '+' : '−'}${num(Math.abs(Math.round(v)))}`);
const period = computed(() => (monthsBack.value === 1 ? 'last month' : `${monthsBack.value} months ago`));
</script>

<template>
    <div v-if="now" class="why-demand">
        <div class="why-head">
            <div>
                <b class="big-num">{{ num(Math.round(demandNow)) }}</b>
                <span class="muted"> phones wanted a month</span>
            </div>
            <b v-if="before" :class="{ up: change > 0.5, down: change < -0.5 }">{{ signed(change) }}</b>
        </div>
        <p v-if="before && main" class="small">
            {{ change > 0 ? 'Up' : 'Down' }} since {{ period }}, mostly because of
            <b>{{ main.label.split(' (')[0].toLowerCase() }}</b>.
        </p>
        <p v-else-if="before" class="muted small">No real change since {{ period }}.</p>

        <div v-if="points.length > 2" class="why-spans" role="radiogroup" aria-label="Compare with">
            <button
                v-for="s in SPANS"
                :key="s.months"
                role="radio"
                :aria-checked="span === s.months"
                :class="{ on: span === s.months }"
                @click="span = s.months"
            >
                {{ s.name }}
            </button>
        </div>

        <div v-for="r in rows" :key="r.key" class="why-row">
            <span class="why-label">{{ r.label }}</span>
            <span class="why-value">
                <b>{{ r.value }}</b>
                <small v-if="before && r.was !== r.value" class="muted">was {{ r.was }}</small>
            </span>
            <span v-if="before" class="why-effect" :class="{ up: r.effect > 0.5, down: r.effect < -0.5 }">{{
                signed(r.effect)
            }}</span>
        </div>
        <p v-if="before" class="muted small">
            The right-hand numbers are phones a month gained or lost from each change. They overlap a little, so they do
            not add up exactly.
        </p>
    </div>
    <p v-else class="muted small">What drives demand here appears once the first month has passed.</p>
</template>
