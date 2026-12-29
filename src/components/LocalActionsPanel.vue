<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { DEPTS, INITIATIVES } from '../data/initiatives';
import { budgetLeft } from '../engine/budget';
import {
    awarenessCeiling,
    countryRunningCost,
    effectiveAwareness,
    effectiveReach,
    localAppeal,
    localCostFactor,
    localProjectsRunning,
    localRefPrice,
    marketPrice,
    modifierProduct,
    priceTolerance,
    reachPlateau
} from '../engine/market';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money, num, pct } from '../utils/format';
import InitiativeRow from './InitiativeRow.vue';

const game = useGameStore();
const p = computed(() => game.player!);
const def = computed(() => (game.selectedCountryId ? COUNTRY_BY_ID[game.selectedCountryId] : null));
const pos = computed(() => (def.value ? p.value.markets[def.value.id] : null));
const id = computed(() => def.value?.id ?? '');
const dept = computed(() => DEPTS.find((d) => d.id === game.localDept)!);
const actions = computed(() =>
    INITIATIVES.filter((i) => i.scope === 'country' && i.id !== 'entry' && i.dept === dept.value.id)
);
const teams = computed(() => localProjectsRunning(p.value));

// Growth: price
const refPrice = computed(() =>
    def.value ? Math.round(localRefPrice(game.state!, def.value) * priceTolerance(p.value, def.value.id)) : 0
);
const globalPrice = computed(() => (def.value ? marketPrice(p.value, def.value, 0) : 0));
const offsetText = computed(() => {
    const o = pos.value?.priceOffset ?? 0;
    if (o === 0) return 'at your global price';
    return `${Math.abs(o) * RULES.priceOffsetStep * 100}% ${o > 0 ? 'above' : 'below'} your global price of $${globalPrice.value}`;
});
const versusBuyers = computed(() => {
    if (!pos.value || !refPrice.value) return '';
    const gap = pos.value.price / refPrice.value - 1;
    if (Math.abs(gap) < 0.02) return 'in line with what buyers expect';
    return `${pct(Math.abs(gap))} ${gap > 0 ? 'above' : 'below'} what buyers expect`;
});
const rivals = computed(() =>
    game
        .state!.companies.filter((c) => !c.isPlayer && c.markets[id.value]?.present)
        .map((c) => ({
            name: c.name,
            price: Math.round(c.markets[id.value].price * modifierProduct(game.state!, 'price', id.value, c.id))
        }))
);

// Operations and governance: what a unit costs here
const globalUnitCost = computed(() =>
    Math.round(p.value.unitCost * modifierProduct(game.state!, 'unitCost', undefined, p.value.id))
);
const localUnitCost = computed(() => Math.round(globalUnitCost.value * localCostFactor(p.value, id.value)));
const margin = computed(() => (pos.value ? pos.value.price - localUnitCost.value : 0));
const marginPct = computed(() => (pos.value && pos.value.price ? margin.value / pos.value.price : 0));

function setOffset(e: Event) {
    game.command({ type: 'setPriceOffset', countryId: id.value, offset: Number((e.target as HTMLInputElement).value) });
}

function resetPrice() {
    game.command({ type: 'setPriceOffset', countryId: id.value, offset: 0 });
}
</script>

<template>
    <div v-if="def && pos && pos.present" class="modal-back" @click.self="game.panel = null">
        <div class="modal" role="dialog" :aria-label="`Local ${dept.name} in ${def.name}`">
            <header>
                <h2>{{ dept.icon }} {{ dept.name }} · {{ def.name }}</h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>

            <div class="tabs" role="tablist" aria-label="Local departments">
                <button
                    v-for="d in DEPTS"
                    :key="d.id"
                    role="tab"
                    :aria-selected="d.id === dept.id"
                    :class="{ on: d.id === dept.id }"
                    @click="game.localDept = d.id"
                >
                    {{ d.icon }} {{ d.name }}
                </button>
            </div>

            <!-- Each department shows the local numbers its actions move -->
            <div v-if="dept.id === 'product'" class="grid2 card">
                <div class="stat">
                    <label>Product appeal here</label><b>{{ localAppeal(p, def).toFixed(0) }} / 100</b>
                </div>
                <div class="stat">
                    <label>From local projects</label><b>+{{ pos.appealBonus }}</b>
                </div>
            </div>

            <div v-if="dept.id === 'growth'" class="card">
                <h3>Product price</h3>
                <div class="price">
                    <label for="local-price">
                        <b class="big-num">${{ pos.price }}</b>
                        <span class="muted"> · {{ offsetText }}</span>
                    </label>
                    <input
                        id="local-price"
                        type="range"
                        :min="-RULES.maxPriceOffset"
                        :max="RULES.maxPriceOffset"
                        step="1"
                        :value="pos.priceOffset"
                        @input="setOffset"
                    />
                    <div class="scale muted small">
                        <span>${{ marketPrice(p, def, -RULES.maxPriceOffset) }}</span>
                        <span>${{ globalPrice }}</span>
                        <span>${{ marketPrice(p, def, RULES.maxPriceOffset) }}</span>
                    </div>
                </div>
                <div class="grid2">
                    <div class="stat">
                        <label>Buyers expect</label><b>${{ refPrice }}</b>
                    </div>
                    <div class="stat">
                        <label>Margin per unit</label
                        ><b :class="{ neg: margin < 0 }">{{ money(margin) }} ({{ pct(marginPct) }})</b>
                    </div>
                    <div class="stat">
                        <label>Awareness here</label
                        ><b>{{ pct(effectiveAwareness(p, id)) }} of {{ pct(awarenessCeiling(p, id)) }}</b>
                    </div>
                    <div class="stat">
                        <label>Reach here</label
                        ><b>{{ pct(effectiveReach(p, id)) }} of {{ pct(reachPlateau(p, id)) }}</b>
                    </div>
                    <div class="stat">
                        <label>Sold last month</label><b>{{ num(pos.units) }} units</b>
                    </div>
                    <div v-for="r in rivals" :key="r.name" class="stat">
                        <label>{{ r.name }}</label><b>${{ r.price }}</b>
                    </div>
                </div>
                <p class="muted small">
                    Your price is {{ versusBuyers }}. Lower prices win more buyers but cut margin. Changing the price is
                    free and instant.
                    <button v-if="pos.priceOffset !== 0" class="link" @click="resetPrice">Reset to global price</button>
                </p>
            </div>

            <div v-if="dept.id === 'operations'" class="grid2 card">
                <div class="stat">
                    <label>Unit cost here</label><b>${{ localUnitCost }}</b>
                </div>
                <div class="stat">
                    <label>Global unit cost</label><b>${{ globalUnitCost }}</b>
                </div>
                <div class="stat">
                    <label>Margin per unit</label
                    ><b :class="{ neg: margin < 0 }">{{ money(margin) }} ({{ pct(marginPct) }})</b>
                </div>
                <div class="stat">
                    <label>Sold last month</label><b>{{ num(pos.units) }} units</b>
                </div>
            </div>

            <div v-if="dept.id === 'governance'" class="grid2 card">
                <div class="stat">
                    <label>Running cost here</label><b>{{ money(countryRunningCost(id, p)) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Profit here</label><b :class="{ neg: pos.profit < 0 }">{{ money(pos.profit) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Revenue here</label><b>{{ money(pos.revenue) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Buyers accept</label><b>${{ refPrice }}</b>
                </div>
            </div>
            <p class="muted small">
                {{ dept.name }} has <b>{{ money(budgetLeft(p, dept.id)) }}</b> available in its budget.
            </p>

            <InitiativeRow v-for="a in actions" :key="a.id" :def-id="a.id" :country-id="id" />

            <p class="muted small">
                {{ teams }} of {{ RULES.maxLocalProjects }} local project teams are busy worldwide. A team is tied up
                while its project runs, then freed. Company-wide decisions are in the main department menus.
            </p>
        </div>
    </div>
</template>
