<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { COMBOS, DEPTS, INITIATIVE_BY_ID, TRACK_ICONS, TRACKS } from '../data/initiatives';
import { budgetLeft } from '../engine/budget';
import { creditLimit } from '../engine/finance';
import {
    capacityAddition,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    timesCompleted
} from '../engine/initiatives';
import { marketingCost, presentMarkets, presentMarketSize } from '../engine/market';
import { effectiveAppeal, lifecyclePhase } from '../engine/product';
import { BAND_NAMES, SCRUTINY_KINDS, scrutinyPressure } from '../engine/scrutiny';
import { annualInterestRate, hasCombo, lvl, scrutinyBand, sizeFactor, upkeepFactor } from '../engine/tracks';
import type { Dept, InitiativeEffect, PricePosition } from '../engine/types';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money, num, pct } from '../utils/format';

type NodeState = 'owned' | 'building' | 'ready' | 'blocked' | 'upcoming';
interface Node {
    /** Level index, 0-based. */
    index: number;
    state: NodeState;
    progress: number;
}

const props = defineProps<{ dept: Dept }>();
const game = useGameStore();
const p = computed(() => game.player!);
const info = computed(() => DEPTS.find((d) => d.id === props.dept)!);

/**
 * The board: one chain of icons per track. A track starts as a single icon; the next level
 * only appears once the one before it has been started.
 */
const board = computed(() => {
    const defs = TRACKS.filter((t) => t.dept === props.dept);
    if (props.dept === 'operations') defs.push(INITIATIVE_BY_ID.capacity);
    return defs.map((def) => {
        const owned = timesCompleted(p.value, def.id);
        const active = p.value.active.find((a) => a.defId === def.id);
        const count = def.levels?.length ?? 1;
        const nodes: Node[] = [];
        if (def.levels) {
            const last = Math.min(count - 1, owned + (active ? 1 : 0));
            for (let i = 0; i <= last; i++) {
                let state: NodeState;
                if (i < owned) state = 'owned';
                else if (i === owned && active) state = 'building';
                else if (i === owned) state = initiativeBlocker(p.value, def.id) ? 'blocked' : 'ready';
                else state = 'upcoming';
                nodes.push({
                    index: i,
                    state,
                    progress: state === 'building' ? 1 - active!.monthsLeft / active!.total : 0
                });
            }
        } else {
            // Repeatable action (capacity): a single icon.
            const state: NodeState = active ? 'building' : initiativeBlocker(p.value, def.id) ? 'blocked' : 'ready';
            nodes.push({ index: 0, state, progress: active ? 1 - active.monthsLeft / active.total : 0 });
        }
        return { def, icon: TRACK_ICONS[def.id] ?? '•', owned, count, active, nodes };
    });
});

const selected = ref<{ id: InitiativeEffect; index: number } | null>(null);
watch(
    () => props.dept,
    () => (selected.value = null)
);

/** Everything the detail card needs about the selected icon. */
const detail = computed(() => {
    const sel = selected.value;
    const lane = sel && board.value.find((l) => l.def.id === sel.id);
    const node = lane?.nodes.find((n) => n.index === sel!.index);
    if (!sel || !lane || !node) return null;
    const def = lane.def;
    const level = def.levels?.[node.index];
    const isNext = node.state === 'ready' || node.state === 'blocked';
    const rate =
        def.id === 'online_ads' ? RULES.tracks.onlineUpkeep : def.id === 'mass_media' ? RULES.tracks.massUpkeep : 0;
    return {
        def,
        node,
        icon: lane.icon,
        title: level ? `${def.name} · Level ${node.index + 1}` : def.name,
        name: level?.name ?? '',
        text: level?.desc ? `${level.desc} ${def.desc}` : def.desc,
        extra: def.id === 'capacity' ? `+${num(capacityAddition(p.value))} units a month.` : '',
        cost: isNext
            ? initiativeCost(p.value, def.id)
            : level
              ? Math.round((level.cost * sizeFactor(p.value)) / 1000) * 1000
              : 0,
        months: isNext ? initiativeDuration(p.value, def.id) : (level?.duration ?? def.duration),
        blocker: node.state === 'blocked' ? initiativeBlocker(p.value, def.id) : '',
        monthsLeft: lane.active?.monthsLeft ?? 0,
        upkeep: Math.round(rate * presentMarketSize(p.value)),
        times: def.levels ? 0 : lane.owned
    };
});

function pick(id: InitiativeEffect, index: number) {
    selected.value = { id, index };
}

function buy() {
    if (detail.value) game.command({ type: 'startInitiative', defId: detail.value.def.id });
}

/** Scrutiny meters: where each stands, where it is heading and what it is doing to the company. */
const scrutiny = computed(() =>
    SCRUTINY_KINDS.map((k) => {
        const value = Math.round(p.value.scrutiny[k.id]);
        const target = scrutinyPressure(game.state!, p.value, k.id);
        const band = scrutinyBand(p.value, k.id);
        return {
            ...k,
            value,
            target,
            band,
            bandName: BAND_NAMES[band],
            trend: target > value + 1 ? '▲' : target < value - 1 ? '▼' : '•',
            effect: band === 3 ? k.crisis : band === 2 ? k.action : band === 1 ? 'Fines possible' : 'No penalty',
            level: lvl(p.value, k.track),
            trackName: INITIATIVE_BY_ID[k.track].name
        };
    })
);
const combos = computed(() =>
    COMBOS.filter((c) => c.dept === props.dept).map((c) => ({
        ...c,
        active: hasCombo(p.value, c.id),
        needsText: c.needs.map(([t, level]) => `${INITIATIVE_BY_ID[t].name} ${level}`).join(' + ')
    }))
);
const levelsOwned = computed(() => board.value.reduce((sum, l) => sum + (l.def.levels ? l.owned : 0), 0));
const levelsTotal = computed(() => board.value.reduce((sum, l) => sum + (l.def.levels?.length ?? 0), 0));
const markets = computed(() => presentMarkets(p.value).length);
const costUp = computed(() => Math.round((sizeFactor(p.value) - 1) * 100));

const POSITIONS: { id: PricePosition; name: string; note: string }[] = [
    { id: 'budget', name: 'Budget', note: '15% below what buyers expect. More buyers, thin margin.' },
    { id: 'standard', name: 'Standard', note: 'Priced at what local buyers expect.' },
    { id: 'premium', name: 'Premium', note: '15% above expectations. Fewer buyers, fat margin.' }
];
const position = computed(() => POSITIONS.find((x) => x.id === p.value.pricePosition)!);

const utilisation = computed(() => (p.value.capacity ? p.value.last.production / p.value.capacity : 0));
const limit = computed(() => creditLimit(p.value));
const rivals = computed(() => game.state!.companies.filter((c) => !c.isPlayer && !c.bankrupt));
</script>

<template>
    <div class="modal-back" @click.self="game.panel = null">
        <div class="modal wide" role="dialog" :aria-label="info.name">
            <header>
                <h2>
                    {{ info.icon }} {{ info.name }}
                    <span class="muted small"> · {{ levelsOwned }} of {{ levelsTotal }} levels</span>
                </h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>

            <div class="budget-strip">
                <span>
                    Budget: <b>{{ money(budgetLeft(p, dept)) }}</b> available ·
                    {{ Math.round(p.budgetShare[dept] * 100) }}% of gross margin
                </span>
                <button class="link" @click="game.panel = 'budget'">Adjust budgets</button>
            </div>

            <p v-if="dept === 'growth' && p.marketingPaused" class="warn">
                ⚠ The Growth fund cannot cover advertising upkeep ({{ money(marketingCost(p)) }}/mo), so advertising is
                on hold and awareness is fading. Give Growth a bigger share of gross margin.
            </p>

            <div v-if="dept === 'governance'" class="card scrutiny">
                <h3>Scrutiny</h3>
                <div v-for="s in scrutiny" :key="s.id" class="scrutiny-row" :class="'band' + s.band">
                    <div class="scrutiny-head">
                        <span
                            ><b>{{ s.icon }} {{ s.name }}</b>
                            <span class="muted small">
                                · held down by {{ s.trackName }} (level {{ s.level }})</span
                            ></span
                        >
                        <b
                            >{{ s.value }} <span class="band-name">{{ s.bandName }}</span></b
                        >
                    </div>
                    <div class="scrutiny-bar" :title="`Heading to ${s.target}`">
                        <i :style="{ width: s.value + '%' }"></i>
                        <span class="tick" style="left: 30%"></span>
                        <span class="tick" style="left: 60%"></span>
                        <span class="tick" style="left: 90%"></span>
                        <span class="target" :style="{ left: s.target + '%' }"></span>
                    </div>
                    <div class="muted small">
                        {{ s.trend }} heading to {{ s.target }} · {{ s.effect }}. {{ s.driver }}
                    </div>
                </div>
                <p class="muted small">
                    30+ fines become possible · 60+ a standing penalty · 90+ a harsher one. Each level of the matching
                    track cuts the pressure by 25%.
                </p>
            </div>

            <div class="board" role="list">
                <div v-for="lane in board" :key="lane.def.id" class="lane" role="listitem">
                    <div class="chain">
                        <button
                            v-for="n in lane.nodes"
                            :key="n.index"
                            class="node"
                            :class="[n.state, { sel: selected?.id === lane.def.id && selected?.index === n.index }]"
                            :style="{ '--p': n.progress }"
                            :aria-label="`${lane.def.name}${lane.def.levels ? ` level ${n.index + 1}` : ''}: ${n.state}`"
                            @click="pick(lane.def.id, n.index)"
                        >
                            <span class="ico">{{ lane.icon }}</span>
                            <span v-if="lane.def.levels" class="num">{{ n.index + 1 }}</span>
                            <span v-else-if="lane.owned" class="num">×{{ lane.owned }}</span>
                        </button>
                    </div>
                    <div class="lane-name">{{ lane.def.name }}</div>
                </div>
            </div>

            <div v-if="detail" class="detail card">
                <div class="detail-ico">{{ detail.icon }}</div>
                <div class="detail-main">
                    <div class="muted small">{{ detail.title }}</div>
                    <b v-if="detail.name">{{ detail.name }}</b>
                    <div class="detail-text">
                        {{ detail.text }} {{ detail.extra }}
                        <template v-if="detail.upkeep">
                            Running cost: {{ money(detail.upkeep) }}/mo per level in your current markets.
                        </template>
                    </div>
                    <div class="detail-meta">
                        <template v-if="detail.node.state === 'owned'">✓ Owned</template>
                        <template v-else-if="detail.node.state === 'building'">
                            In progress — {{ detail.monthsLeft }} mo left
                        </template>
                        <template v-else>
                            {{ money(detail.cost) }} · {{ detail.months }} mo
                            <span v-if="detail.node.state === 'upcoming'" class="why">
                                · Finish level {{ detail.node.index }} first
                            </span>
                            <span v-else-if="detail.blocker" class="why">· {{ detail.blocker }}</span>
                        </template>
                    </div>
                </div>
                <button
                    v-if="detail.node.state === 'ready' || detail.node.state === 'blocked'"
                    class="btn primary"
                    :disabled="detail.node.state === 'blocked' || game.state?.status !== 'playing'"
                    @click="buy"
                >
                    {{ detail.def.levels ? 'Buy' : 'Start' }}
                </button>
            </div>
            <p v-else class="detail-hint muted">
                Pick an icon to see what it does. Buying a level reveals the next one.
            </p>

            <div v-if="combos.length" class="combos">
                <span v-for="c in combos" :key="c.id" class="combo" :class="{ on: c.active }">
                    <b>{{ c.active ? '★' : '☆' }} {{ c.name }}</b>
                    <span class="muted small"> {{ c.desc }} {{ c.active ? 'Active.' : `Needs ${c.needsText}.` }} </span>
                </span>
            </div>

            <details v-if="dept === 'growth'" class="more">
                <summary>
                    Price positioning · {{ position.name }} · advertising {{ money(marketingCost(p)) }}/mo
                </summary>
                <div class="options">
                    <button
                        v-for="x in POSITIONS"
                        :key="x.id"
                        :class="{ on: p.pricePosition === x.id }"
                        @click="game.command({ type: 'setPricePosition', position: x.id })"
                    >
                        <b>{{ x.name }}</b>
                        <span>{{ x.id === 'budget' ? '−15%' : x.id === 'premium' ? '+15%' : 'At par' }}</span>
                    </button>
                </div>
                <p class="muted small">
                    {{ position.note }} Prices scale to each country's purchasing power; unit cost is ${{ p.unitCost }}.
                    Advertising upkeep is paid from this budget. Enter new markets by clicking a region on the map.
                </p>
            </details>

            <details v-if="dept === 'product'" class="more">
                <summary>
                    Generation {{ p.product.generation }} · {{ lifecyclePhase(p.product.ageMonths) }} · appeal
                    {{ effectiveAppeal(p.product).toFixed(0) }}
                </summary>
                <div class="grid2">
                    <div class="stat">
                        <label>Age</label><b>{{ p.product.ageMonths }} months</b>
                    </div>
                    <div class="stat">
                        <label>Base appeal now</label><b>{{ effectiveAppeal(p.product).toFixed(0) }} / 100</b>
                    </div>
                    <div v-for="r in rivals" :key="r.id" class="stat">
                        <label>{{ r.name }}</label><b
                            >Gen {{ r.product.generation }} · appeal {{ effectiveAppeal(r.product).toFixed(0) }}</b
                        >
                    </div>
                </div>
            </details>

            <details v-if="dept === 'operations'" class="more">
                <summary>
                    Capacity {{ num(p.capacity) }} units/mo · {{ pct(utilisation) }} used · unit cost ${{ p.unitCost }}
                </summary>
                <div class="grid2">
                    <div class="stat">
                        <label>Factory upkeep</label
                        ><b>{{ money(p.capacity * RULES.capacityUpkeep * upkeepFactor(p)) }}/mo</b>
                    </div>
                    <div class="stat">
                        <label>Inventory</label><b>{{ num(p.inventory) }} units</b>
                    </div>
                    <div class="stat">
                        <label>Demand last month</label
                        ><b :class="{ neg: p.last.unitsDemanded > p.last.unitsSold }"
                            >{{ num(p.last.unitsDemanded) }} wanted · {{ num(p.last.unitsSold) }} sold</b
                        >
                    </div>
                </div>
            </details>

            <details v-if="dept === 'governance'" class="more">
                <summary>Treasury · cash {{ money(p.cash) }} · debt {{ money(p.debt) }} of {{ money(limit) }}</summary>
                <div class="grid2">
                    <div class="stat">
                        <label>Owed by customers</label><b>{{ money(p.receivables) }}</b>
                    </div>
                    <div class="stat">
                        <label>Collected each month</label><b>{{ pct(p.collectionRate) }}</b>
                    </div>
                </div>
                <div class="row">
                    <button
                        class="btn primary"
                        :disabled="p.debt + RULES.loanStep > limit"
                        @click="game.command({ type: 'loan', amount: RULES.loanStep })"
                    >
                        Borrow {{ money(RULES.loanStep) }}
                    </button>
                    <button
                        class="btn"
                        :disabled="p.debt <= 0 || p.cash <= 0"
                        @click="game.command({ type: 'repay', amount: RULES.loanStep })"
                    >
                        Repay {{ money(Math.min(RULES.loanStep, p.debt)) }}
                    </button>
                    <button class="btn" @click="game.panel = 'report'">Open financial report</button>
                </div>
                <p class="muted small">
                    Interest {{ pct(annualInterestRate(p)) }} a year. The limit grows with revenue. Borrowing is not
                    paid from a department budget.
                </p>
            </details>

            <p class="muted small foot">
                Two projects at a time per department.
                <template v-if="costUp > 0">
                    Level prices are {{ costUp }}% higher because you sell in {{ markets }} markets.
                </template>
                <template v-else
                    >Level prices rise {{ RULES.trackCostPerMarket * 100 }}% with each market you add.</template
                >
            </p>
        </div>
    </div>
</template>
