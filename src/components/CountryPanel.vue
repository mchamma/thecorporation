<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import {
    awarenessCeiling,
    countryRunningCost,
    effectiveAwareness,
    effectiveReach,
    isPrimed,
    localRefPrice,
    marketPhase,
    marketPrice,
    modifierProduct,
    offerParts,
    PHASES,
    reachPlateau
} from '../engine/market';
import { entryComplianceNeed, isLarge, isWealthy } from '../engine/tracks';
import { regionUnitCost } from '../engine/finance';
import { boost } from '../engine/officers';
import { RULES } from '../industries/consumer-electronics';
import { MAP_MODES, useGameStore } from '../stores/game';
import { dateLabel, initial, money, num, pct } from '../utils/format';
import InitiativeRow from './InitiativeRow.vue';
import DemandWhy from './DemandWhy.vue';
import SupplyChart from './SupplyChart.vue';

const game = useGameStore();
const def = computed(() => (game.selectedCountryId ? COUNTRY_BY_ID[game.selectedCountryId] : null));
const pos = computed(() => (def.value && game.player ? game.player.markets[def.value.id] : null));
/** The panel shows one view at a time: the same one the map is coloured by. */
const mode = computed(() => game.mapMode);
const myShare = computed(() => pos.value?.share ?? 0);
/** What it costs to sell here each month, before advertising. */
const running = computed(() => (def.value && game.player ? countryRunningCost(def.value.id, game.player) : 0));
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

const rows = computed(() => {
    const s = game.state;
    if (!s || !def.value) return [];
    const id = def.value.id;
    const list = s.companies
        .filter((c) => c.markets[id].present)
        .map((c) => ({
            name: c.isPlayer ? 'You' : c.name,
            letter: initial(c.name),
            color: hex(c.color),
            share: c.markets[id].share,
            price: Math.round(c.markets[id].price * modifierProduct(s, 'price', id, c.id))
        }));
    const rest = Math.max(0, 1 - list.reduce((sum, r) => sum + r.share, 0));
    return [...list, { name: 'Local brands & non-buyers', letter: '', color: '#5a6675', share: rest, price: 0 }];
});

/**
 * Why each rival sells more or less than you here: its offer set against yours, part by part, with
 * the parts that count for most first. The figures are the ones the split of demand is made from.
 */
const CLASS = RULES.tracks.phoneClass;
const versus = computed(() => {
    const s = game.state;
    const me = game.player;
    if (!s || !me || !def.value || !pos.value?.present) return [];
    const mine = offerParts(s, me, def.value);
    if (!mine) return [];
    const id = def.value.id;
    return s.companies
        .filter((c) => !c.isPlayer)
        .map((c) => ({ c, o: offerParts(s, c, def.value!) }))
        .filter((x) => x.o)
        .sort((a, b) => b.c.markets[id].share - a.c.markets[id].share)
        .map(({ c, o }) => {
            const r = o!;
            const price = (n: number) => `$${Math.round(n)}`;
            // How much each part multiplies their pull against yours (1 = level). Appeal counts twice over.
            const parts = [
                {
                    edge: r.awareness / mine.awareness,
                    win: 'higher awareness',
                    lose: 'lower awareness',
                    them: pct(r.awareness),
                    you: pct(mine.awareness)
                },
                {
                    edge: r.reach / mine.reach,
                    win: 'higher reach',
                    lose: 'lower reach',
                    them: pct(r.reach),
                    you: pct(mine.reach)
                },
                {
                    edge: (r.appeal / mine.appeal) ** 2,
                    win: 'a more appealing phone',
                    lose: 'a less appealing phone',
                    them: `${Math.round(r.appeal * 100)}`,
                    you: `${Math.round(mine.appeal * 100)}`
                },
                // What buyers make of the price has two sides: the price itself, and the class of phone it is asked for.
                ...(Math.abs(Math.log(r.priceFactor / mine.priceFactor)) > Math.log(1.05)
                    ? [
                          {
                              edge: (mine.price / r.price) ** RULES.priceElasticity,
                              win: 'a lower price',
                              lose: 'a higher price',
                              them: price(r.price),
                              you: price(mine.price)
                          },
                          {
                              edge:
                                  ((1 + CLASS.tolerance[r.phoneClass]) / (1 + CLASS.tolerance[mine.phoneClass])) **
                                  RULES.priceElasticity,
                              win: 'a higher class of phone, so buyers accept its price more readily',
                              lose: 'a lower class of phone, so buyers accept its price less readily',
                              them: CLASS.names[r.phoneClass],
                              you: CLASS.names[mine.phoneClass]
                          }
                      ]
                    : []),
                {
                    edge: r.loyalty / mine.loyalty,
                    win: 'more loyal buyers',
                    lose: 'fewer loyal buyers',
                    them: '',
                    you: ''
                }
            ].filter((x) => Number.isFinite(x.edge));
            const line = (x: (typeof parts)[number], ahead: boolean) =>
                `${ahead ? x.win : x.lose}${x.them ? ` (${x.them} vs your ${x.you})` : ''}`;
            const ahead = parts.filter((x) => x.edge > 1.05).sort((a, b) => b.edge - a.edge);
            const behind = parts.filter((x) => x.edge < 1 / 1.05).sort((a, b) => a.edge - b.edge);
            const lead = c.markets[id].share - pos.value!.share;
            return {
                name: c.name,
                color: hex(c.color),
                letter: initial(c.name),
                verdict:
                    Math.abs(lead) < 0.005
                        ? 'Level with you'
                        : lead > 0
                          ? `Ahead of you by ${pct(lead, 1)}`
                          : `Behind you by ${pct(-lead, 1)}`,
                winning: lead > 0,
                ahead: ahead.map((x) => line(x, true)),
                behind: behind.map((x) => line(x, false))
            };
        });
});

const refPrice = computed(() => (game.state && def.value ? Math.round(localRefPrice(game.state, def.value)) : 0));
const unmet = computed(() => (pos.value ? Math.max(0, Math.floor(pos.value.demand) - pos.value.units) : 0));
const isHome = computed(() => def.value?.id === game.player?.homeId);
const homeName = computed(() => (game.player ? COUNTRY_BY_ID[game.player.homeId].name : ''));
/**
 * What one phone sold here costs to supply this month: made in this region's factory, or, with no
 * factory here, made at home and shipped in.
 */
const unitCost = computed(() => {
    const s = game.state;
    const p = game.player;
    if (!s || !p || !def.value || !pos.value) return { cost: 0, note: '' };
    if (isHome.value || pos.value.capacity > 0) return { cost: regionUnitCost(s, p, def.value.id), note: 'made here' };
    const freight = Math.round(RULES.supply.shippingCostPerUnit * (1 - 2 * boost(p, 'logistics')));
    return { cost: regionUnitCost(s, p, p.homeId) + freight, note: `made in ${homeName.value}, $${freight} freight` };
});
/** Units the home region shipped to the others last month. */
const shippedOut = computed(() =>
    game.player ? Object.values(game.player.markets).reduce((sum, m) => sum + (m.present ? m.shipped : 0), 0) : 0
);
function setTransfer(on: boolean) {
    if (def.value) game.command({ type: 'setTransfer', countryId: def.value.id, on });
}
const conditions = computed(() =>
    (game.state?.modifiers ?? []).filter((m) => m.countryId === def.value?.id).map((m) => m.label)
);

// Global-tier engine, as it applies to this market.
const phaseIndex = computed(() =>
    game.player && def.value && pos.value?.present ? PHASES.indexOf(marketPhase(game.player, def.value.id)) : -1
);
const awareness = computed(() => (game.player && def.value ? effectiveAwareness(game.player, def.value.id) : 0));
const ceiling = computed(() => (game.player && def.value ? awarenessCeiling(game.player, def.value.id) : 0));
const plateau = computed(() => (game.player && def.value ? reachPlateau(game.player, def.value.id) : 0));
const awarenessTrend = computed(() => {
    const gap = ceiling.value - (pos.value?.awareness ?? 0);
    return gap > 0.01 ? '▲ rising' : gap < -0.01 ? '▼ fading' : '● steady';
});
const reachTrend = computed(() => ((pos.value?.reach ?? 0) < plateau.value - 0.005 ? '▲ growing' : '● at plateau'));
const reach = computed(() => (game.player && def.value ? effectiveReach(game.player, def.value.id) : 0));
const primed = computed(() => !!game.player && !!def.value && isPrimed(game.player, def.value.id));

// Price: the one setting that is made region by region.
const globalPrice = computed(() => (game.player && def.value ? marketPrice(game.player, def.value, 0) : 0));
const offsetLabel = computed(() => {
    const o = pos.value?.priceOffset ?? 0;
    if (o === 0) return 'your global price';
    return `${Math.abs(o) * RULES.priceOffsetStep * 100}% ${o > 0 ? 'above' : 'below'} your global price of $${globalPrice.value}`;
});
const versusBuyers = computed(() => {
    if (!pos.value || !refPrice.value) return '';
    const gap = pos.value.price / refPrice.value - 1;
    if (Math.abs(gap) < 0.02) return 'in line with what buyers expect';
    return `${pct(Math.abs(gap))} ${gap > 0 ? 'above' : 'below'} what buyers expect`;
});
function setOffset(e: Event) {
    if (!def.value) return;
    game.command({
        type: 'setPriceOffset',
        countryId: def.value.id,
        offset: Number((e.target as HTMLInputElement).value)
    });
}
const traitHelp = {
    wealth: 'Wealthy markets respond best to Online ads, Retail partners and Product design; emerging markets to Distributors, Performance and Emerging-market operations.',
    size: 'Large markets respond best to Mass media.',
    far: 'Far from your home region: needs Compliance level 2 at home before you can enter. Regions next door need level 1.'
};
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
                <h2>
                    {{ def.name }}
                    <span
                        v-if="def.id === game.player?.homeId"
                        :title="game.player.hq ? `Headquarters: ${game.player.hq}` : 'Headquarters'"
                        >★</span
                    >
                </h2>
                <div class="sub">
                    Demand {{ num(game.state!.demand[def.id] ?? def.marketSize) }} units/mo · growth
                    {{ pct(def.growth, 1) }}/yr
                </div>
                <div class="traits">
                    <span class="chip" :title="traitHelp.wealth">{{ isWealthy(def) ? 'Wealthy' : 'Emerging' }}</span>
                    <span class="chip" :title="traitHelp.size">{{ isLarge(def) ? 'Large' : 'Small' }}</span>
                    <span
                        v-if="!isHome && !pos.present && entryComplianceNeed(game.player!, def.id) > 1"
                        class="chip warn-chip"
                        :title="traitHelp.far"
                        >Far from home</span
                    >
                </div>
            </div>
            <button class="btn icon" aria-label="Close" @click="game.selectedCountryId = null">✕</button>
        </header>

        <nav v-if="pos.present" class="panel-modes" role="tablist" aria-label="What to show">
            <button
                v-for="m in MAP_MODES"
                :key="m.id"
                role="tab"
                :aria-selected="mode === m.id"
                :class="{ on: mode === m.id }"
                @click="game.mapMode = m.id"
            >
                {{ m.name }}
            </button>
        </nav>

        <div
            v-if="pos.present && mode === 'share'"
            class="phase-bar"
            :aria-label="`Market phase: ${PHASES[phaseIndex]}`"
        >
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
                You already sell next door: entry is {{ pct(RULES.spilloverDiscount) }} cheaper and you start with some
                awareness here.
            </p>
            <InitiativeRow def-id="entry" :country-id="def.id" />
        </section>

        <!-- Share: how you are doing here at a glance -->
        <section v-if="pos.present && mode === 'share'">
            <h3>Your share here</h3>
            <div class="grid2">
                <div class="stat">
                    <label>Share of the market</label><b>{{ pct(myShare, 1) }}</b>
                </div>
                <div class="stat">
                    <label>Units sold</label><b>{{ num(pos.units) }}/mo</b>
                </div>
            </div>
            <p v-if="unmet > 0 && game.state!.month > 0" class="warn">
                ⚠ {{ num(unmet) }} units of demand went unserved last month. See Supply.
            </p>
        </section>

        <section v-if="pos.present && mode === 'share'">
            <h3>Demand here, and why</h3>
            <DemandWhy :region-id="def.id" />
        </section>

        <!-- Awareness: the two things Marketing moves -->
        <section v-if="pos.present && mode === 'awareness'">
            <h3>Your position</h3>
            <div class="gauge">
                <div class="gauge-line">
                    <span
                        >Awareness <b>{{ pct(awareness) }}</b></span
                    >
                    <span class="muted small">{{ awarenessTrend }}</span>
                </div>
                <span class="meter" :title="`Awareness is heading to ${pct(ceiling)}`">
                    <i :style="{ width: awareness * 100 + '%' }"></i>
                    <em :style="{ left: ceiling * 100 + '%' }"></em>
                </span>
            </div>
            <div class="gauge">
                <div class="gauge-line">
                    <span
                        >Distribution reach <b>{{ pct(reach) }}</b></span
                    >
                    <span class="muted small">{{ reachTrend }}</span>
                </div>
                <span class="meter" :title="`Reach can grow to ${pct(plateau)}`">
                    <i :style="{ width: reach * 100 + '%' }"></i>
                    <em :style="{ left: plateau * 100 + '%' }"></em>
                </span>
            </div>
            <p class="muted small">The markers show where your Marketing levels are taking this market.</p>
            <p class="wom small">
                💬
                <template v-if="pos.owners >= 1">
                    <b>{{ num(Math.round(pos.owners)) }}</b> owners here are spreading the word:
                    <b>+{{ (pos.wordOfMouth * 100).toFixed(2) }}</b> points of awareness a month.
                </template>
                <template v-else
                    >Word of mouth starts with your first buyers. Your web store is open to everyone.</template
                >
            </p>
        </section>

        <!-- Profit: what this region earns, and the price that drives it -->
        <section v-if="pos.present && mode === 'profit'">
            <h3>Profit here</h3>
            <div class="grid2">
                <div class="stat">
                    <label>Profit</label><b :class="{ neg: pos.profit < 0 }">{{ money(pos.profit) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Revenue</label><b>{{ money(pos.revenue) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Units sold</label><b>{{ num(pos.units) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Office and sales network</label><b>{{ money(running) }}/mo</b>
                </div>
                <div class="stat">
                    <label>Unit cost · {{ unitCost.note }}</label
                    ><b>${{ num(unitCost.cost) }}</b>
                </div>
                <div class="stat">
                    <label>Margin per phone at ${{ pos.price }}</label
                    ><b :class="{ neg: pos.price < unitCost.cost }"
                        >${{ num(pos.price - unitCost.cost) }} ·
                        {{ pct(pos.price ? (pos.price - unitCost.cost) / pos.price : 0) }}</b
                    >
                </div>
            </div>
        </section>

        <section v-if="pos.present && mode === 'supply'">
            <h3>Supply here</h3>
            <div class="grid2">
                <div class="stat">
                    <label>Factory here</label><b>{{ pos.capacity ? num(pos.capacity) + ' units/mo' : 'None' }}</b>
                </div>
                <div class="stat">
                    <label>Made last month</label><b>{{ num(pos.produced) }}</b>
                </div>
                <div class="stat">
                    <label>Stock here</label><b>{{ num(pos.inventory) }}</b>
                </div>
                <div v-if="isHome" class="stat">
                    <label>Shipped to other regions</label><b>{{ num(shippedOut) }}</b>
                </div>
                <div v-else class="stat">
                    <label>Shipped in from {{ homeName }}</label
                    ><b>{{ num(pos.shipped) }}</b>
                </div>
            </div>
            <label v-if="!isHome" class="check">
                <input
                    id="region-transfer"
                    class="switch"
                    role="switch"
                    type="checkbox"
                    :checked="pos.transfer"
                    @change="setTransfer(($event.target as HTMLInputElement).checked)"
                />
                Ship from {{ homeName }} when this region runs short (${{ RULES.supply.shippingCostPerUnit }} a phone)
            </label>
            <p v-if="unmet > 0 && game.state!.month > 0" class="warn">
                ⚠ {{ num(unmet) }} units of demand went unserved last month.
                <template v-if="pos.capacity > 0 && pos.produced < pos.capacity">
                    The factory here had planned for fewer buyers and has capacity to spare: it follows demand and
                    catches up next month.
                </template>
                <template v-else-if="isHome">Expand the factory here (Operations) or raise the price below.</template>
                <template v-else-if="pos.transfer">
                    {{ homeName }} had no spare stock to send. Expand a factory, here or at home, or raise the price
                    below.
                </template>
                <template v-else
                    >Build a factory here (Operations), switch shipping on, or raise the price below.</template
                >
            </p>
            <SupplyChart v-if="game.state!.history.length" :region-id="def.id" :home="isHome" />
            <p v-else class="muted small">
                The supply and demand chart appears here once the first month has passed. Set a speed to start the
                clock.
            </p>
        </section>

        <section v-if="!pos.present || mode === 'share' || mode === 'competition'">
            <h3>Who is winning here</h3>
            <div v-for="r in rows" :key="r.name" class="share-row">
                <span class="dot" :class="{ logo: r.letter }" :style="{ background: r.color }">{{ r.letter }}</span>
                <span class="grow">{{ r.name }}</span>
                <span v-if="r.price && (mode === 'competition' || !pos.present)" class="muted">${{ r.price }}</span>
                <span class="val">{{ pct(r.share, 1) }}</span>
                <span class="meter"><i :style="{ width: r.share * 100 + '%', background: r.color }"></i></span>
            </div>
        </section>

        <section v-if="pos.present && mode === 'competition' && versus.length">
            <h3>Why</h3>
            <div v-for="r in versus" :key="r.name" class="versus" :class="{ winning: r.winning }">
                <div class="who">
                    <span class="dot logo" :style="{ background: r.color }">{{ r.letter }}</span>
                    <b class="grow">{{ r.name }}</b>
                    <span class="verdict">{{ r.verdict }}</span>
                </div>
                <ul>
                    <li v-for="x in r.ahead" :key="x" class="up">▲ They have {{ x }}</li>
                    <li v-for="x in r.behind" :key="x" class="down">▼ They have {{ x }}</li>
                    <li v-if="!r.ahead.length && !r.behind.length" class="muted">Their offer is much like yours.</li>
                </ul>
            </div>
            <p class="muted small">
                ▲ pulls buyers to them, ▼ to you. The biggest reason is listed first. Appeal is scored against a
                standard phone at 100.
            </p>
        </section>

        <section v-if="pos.present && (mode === 'profit' || mode === 'competition')">
            <h3>Price here</h3>
            <div class="price">
                <label for="region-price">
                    <b class="big-num">${{ pos.price }}</b>
                    <span class="muted"> · {{ offsetLabel }}</span>
                </label>
                <input
                    id="region-price"
                    type="range"
                    :min="-RULES.maxPriceOffset"
                    :max="RULES.maxPriceOffset"
                    step="1"
                    :value="pos.priceOffset"
                    :disabled="!playing"
                    @input="setOffset"
                />
                <div class="scale muted small">
                    <span>${{ marketPrice(game.player!, def, -RULES.maxPriceOffset) }}</span>
                    <span>${{ globalPrice }}</span>
                    <span>${{ marketPrice(game.player!, def, RULES.maxPriceOffset) }}</span>
                </div>
            </div>
            <p class="muted small">Buyers here expect about ${{ refPrice }}: you are {{ versusBuyers }}.</p>
        </section>

        <section v-if="!pos.present || mode === 'share'">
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
