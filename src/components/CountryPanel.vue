<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { DEPTS, INITIATIVE_BY_ID, LOCAL_ACTION_IDS } from '../data/initiatives';
import { timesCompleted } from '../engine/initiatives';
import {
    awarenessCeiling,
    localProjectsRunning,
    countryRunningCost,
    effectiveAwareness,
    effectiveReach,
    hasTradePromo,
    hasAdBlitz,
    isPrimed,
    localRefPrice,
    marketPhase,
    modifierProduct,
    PHASES,
    reachPlateau
} from '../engine/market';
import { RULES } from '../industries/consumer-electronics';
import { isLarge, isRegulated, isWealthy } from '../engine/tracks';
import { useGameStore } from '../stores/game';
import { dateLabel, money, num, pct } from '../utils/format';
import InitiativeRow from './InitiativeRow.vue';

const game = useGameStore();
const def = computed(() => (game.selectedCountryId ? COUNTRY_BY_ID[game.selectedCountryId] : null));
const pos = computed(() => (def.value && game.player ? game.player.markets[def.value.id] : null));
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

const rows = computed(() => {
    const s = game.state;
    if (!s || !def.value) return [];
    const id = def.value.id;
    const list = s.companies
        .filter((c) => c.markets[id].present)
        .map((c) => ({
            name: c.isPlayer ? 'You' : c.name,
            color: hex(c.color),
            share: c.markets[id].share,
            price: Math.round(c.markets[id].price * modifierProduct(s, 'price', id, c.id))
        }));
    const rest = Math.max(0, 1 - list.reduce((sum, r) => sum + r.share, 0));
    return [...list, { name: 'Local brands & unserved', color: '#5a6675', share: rest, price: 0 }];
});

const refPrice = computed(() => (game.state && def.value ? Math.round(localRefPrice(game.state, def.value)) : 0));
const unmet = computed(() => (pos.value ? Math.max(0, pos.value.demand - pos.value.units) : 0));
const conditions = computed(() =>
    (game.state?.modifiers ?? []).filter((m) => m.countryId === def.value?.id).map((m) => m.label)
);

// Global-tier engine, as it applies to this market.
const phaseIndex = computed(() =>
    game.player && def.value && pos.value?.present ? PHASES.indexOf(marketPhase(game.player, def.value.id)) : -1
);
const awareness = computed(() => (game.player && def.value ? effectiveAwareness(game.player, def.value.id) : 0));
const ceiling = computed(() => (game.player ? awarenessCeiling(game.player, def.value?.id) : 0));
const plateau = computed(() => (game.player ? reachPlateau(game.player, def.value?.id) : 0));
const blitz = computed(() => !!game.player && !!def.value && hasAdBlitz(game.player, def.value.id));
const awarenessTrend = computed(() => {
    const gap = ceiling.value - (pos.value?.awareness ?? 0);
    return gap > 0.01 ? '▲ rising' : gap < -0.01 ? '▼ fading' : '● steady';
});
const reachTrend = computed(() => ((pos.value?.reach ?? 0) < plateau.value - 0.005 ? '▲ growing' : '● at plateau'));
const reach = computed(() => (game.player && def.value ? effectiveReach(game.player, def.value.id) : 0));
const promo = computed(() => !!game.player && !!def.value && hasTradePromo(game.player, def.value.id));
const primed = computed(() => !!game.player && !!def.value && isPrimed(game.player, def.value.id));

// Local tier.
const slots = computed(() => (game.player ? localProjectsRunning(game.player) : 0));
const offsetLabel = computed(() => {
    const o = pos.value?.priceOffset ?? 0;
    return o === 0 ? '(global price)' : `(${o > 0 ? '+' : '−'}${Math.abs(o) * RULES.priceOffsetStep * 100}% local)`;
});

/** Local department actions in this market, with their state. */
const localActions = computed(() => {
    const p = game.player;
    const id = def.value?.id;
    if (!p || !id) return [];
    return LOCAL_ACTION_IDS.map((a) => ({
        def: INITIATIVE_BY_ID[a],
        active: p.active.find((x) => x.defId === a && x.countryId === id),
        done: timesCompleted(p, a, id) > 0 && !INITIATIVE_BY_ID[a].temporary
    }));
});
const traitHelp = {
    wealth: 'Wealthy markets respond best to Online ads, Retail partners and Engineering; emerging markets to Distributors, Performance and Emerging-market operations.',
    size: 'Large markets respond best to Mass media.',
    regulated: 'Needs Compliance level 2 before you can enter.'
};
const inPlace = computed(() => localActions.value.filter((x) => x.active || x.done));
/** One button per department: how many of its local actions are done or running here. */
const localDepts = computed(() =>
    DEPTS.map((d) => {
        const mine = localActions.value.filter((x) => x.def.dept === d.id);
        return {
            ...d,
            total: mine.length,
            done: mine.filter((x) => x.done).length,
            running: mine.some((x) => x.active)
        };
    })
);
const playing = computed(() => game.state?.status === 'playing');

const news = computed(() =>
    (game.state?.log ?? [])
        .filter((e) => e.countryId === def.value?.id)
        .slice(-8)
        .reverse()
);
</script>

<template>
    <aside v-if="def && pos" class="panel country">
        <header>
            <div>
                <h2>{{ def.name }} <span v-if="def.id === game.player?.homeId" title="Headquarters">★</span></h2>
                <div class="sub">
                    Demand {{ num(game.state!.demand[def.id] ?? def.marketSize) }} units/mo · growth
                    {{ pct(def.growth, 1) }}/yr
                </div>
                <div class="traits">
                    <span class="chip" :title="traitHelp.wealth">{{ isWealthy(def) ? 'Wealthy' : 'Emerging' }}</span>
                    <span class="chip" :title="traitHelp.size">{{ isLarge(def) ? 'Large' : 'Small' }}</span>
                    <span v-if="isRegulated(def.id)" class="chip warn-chip" :title="traitHelp.regulated"
                        >Regulated</span
                    >
                </div>
            </div>
            <button class="btn icon" aria-label="Close" @click="game.selectedCountryId = null">✕</button>
        </header>

        <div v-if="pos.present" class="phase-bar" :aria-label="`Market phase: ${PHASES[phaseIndex]}`">
            <span v-for="(ph, i) in PHASES" :key="ph" :class="{ now: i === phaseIndex, past: i < phaseIndex }">
                {{ ph }}
            </span>
        </div>

        <div v-if="conditions.length" class="tags">
            <span v-for="c in conditions" :key="c" class="tag">{{ c }}</span>
        </div>

        <!-- Not entered: one decision -->
        <section v-if="!pos.present">
            <p class="muted">
                You do not sell here yet. Buyers expect to pay about ${{ refPrice }}. A sales office costs
                {{ money(countryRunningCost(def.id, game.player ?? undefined)) }}/mo to run, plus advertising upkeep for
                this market.
            </p>
            <p v-if="primed" class="warn">
                You already sell next door: entry is {{ pct(RULES.spilloverDiscount) }} cheaper and you start better
                known here.
            </p>
            <InitiativeRow def-id="entry" :country-id="def.id" />
        </section>

        <!-- Entered: watch the engine, apply boosts -->
        <section v-else>
            <h3>Your position</h3>
            <div class="gauge">
                <div class="gauge-line">
                    <span
                        >Awareness <b>{{ pct(awareness) }}</b><span v-if="blitz"> ⚡</span></span
                    >
                    <span class="muted small">{{ blitz ? 'ad blitz running' : awarenessTrend }}</span>
                </div>
                <span class="meter" :title="`Awareness is heading to ${pct(ceiling)}`">
                    <i :style="{ width: awareness * 100 + '%' }"></i>
                    <em :style="{ left: ceiling * 100 + '%' }"></em>
                </span>
            </div>
            <div class="gauge">
                <div class="gauge-line">
                    <span
                        >Distribution reach <b>{{ pct(reach) }}</b><span v-if="promo"> ⚡</span></span
                    >
                    <span class="muted small">{{ promo ? 'trade promotion running' : reachTrend }}</span>
                </div>
                <span class="meter" :title="`Reach can grow to ${pct(plateau)}`">
                    <i :style="{ width: reach * 100 + '%' }"></i>
                    <em :style="{ left: plateau * 100 + '%' }"></em>
                </span>
            </div>
            <p class="muted small">The markers show where your Growth levels are taking this market.</p>
            <div class="grid2">
                <div class="stat">
                    <label>Units sold</label><b>{{ num(pos.units) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Profit</label><b :class="{ neg: pos.profit < 0 }">{{ money(pos.profit) }}/mo</b>
                </div>
            </div>
            <p v-if="unmet > 0 && game.state!.month > 0" class="warn">
                ⚠ {{ num(unmet) }} units of demand went unserved last month. You are out of stock — expand capacity
                (Operations) or raise the price in the local Growth menu.
            </p>
        </section>

        <section>
            <h3>Who is winning here</h3>
            <div v-for="r in rows" :key="r.name" class="share-row">
                <span class="dot" :style="{ background: r.color }"></span>
                <span class="grow">{{ r.name }}</span>
                <span v-if="r.price" class="muted">${{ r.price }}</span>
                <span class="val">{{ pct(r.share, 1) }}</span>
                <span class="meter"><i :style="{ width: r.share * 100 + '%', background: r.color }"></i></span>
            </div>
        </section>

        <section v-if="pos.present">
            <h3>Local departments · {{ slots }}/{{ RULES.maxLocalProjects }} project teams busy</h3>
            <div class="local-depts">
                <button
                    v-for="d in localDepts"
                    :key="d.id"
                    :disabled="!playing"
                    :aria-label="`Local ${d.name}: ${d.done} of ${d.total} in place`"
                    @click="game.openLocal(d.id)"
                >
                    <span class="ico">{{ d.icon }}</span>
                    <span>{{ d.name }}</span>
                    <span class="muted">{{ d.running ? '⚡ ' : '' }}{{ d.done }}/{{ d.total }}</span>
                </button>
            </div>
            <div class="act">
                <div class="act-line">
                    <span class="grow">Price</span>
                    <span>
                        <b>${{ pos.price }}</b> <span class="muted">{{ offsetLabel }}</span>
                    </span>
                </div>
            </div>
            <div v-for="b in inPlace" :key="b.def.id" class="act">
                <div class="act-line">
                    <span class="grow">{{ b.def.name }}</span>
                    <span v-if="b.active" class="muted">{{ b.active.monthsLeft }} mo left</span>
                    <span v-else class="done">✓ In place</span>
                </div>
                <span v-if="b.active" class="progress">
                    <i :style="{ width: (1 - b.active.monthsLeft / b.active.total) * 100 + '%' }"></i>
                </span>
            </div>
        </section>

        <section>
            <h3>News from {{ def.name }}</h3>
            <div v-for="(e, i) in news" :key="i" class="news static" :class="e.kind">
                <b>{{ e.title }}</b>
                <span>{{ e.text }}</span>
                <span class="muted">{{ dateLabel(e.month) }}</span>
            </div>
            <p v-if="!news.length" class="muted small">No news from this market yet.</p>
        </section>
    </aside>
</template>
