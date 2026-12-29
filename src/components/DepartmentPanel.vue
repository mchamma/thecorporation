<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { COMBOS, DEPTS, INITIATIVE_BY_ID, LEVEL_ICONS, TRACK_ICONS, TRACKS } from '../data/initiatives';
import { creditLimit } from '../engine/finance';
import {
    capacityAddition,
    initiativeBlocker,
    initiativeCost,
    actionPlan,
    initiativeDuration,
    timesCompleted
} from '../engine/initiatives';
import { marketingCost, presentMarkets } from '../engine/market';
import { effectiveAppeal, lifecyclePhase } from '../engine/product';
import { BAND_NAMES, SCRUTINY_KINDS, scrutinyPressure } from '../engine/scrutiny';
import {
    annualInterestRate,
    collectionRate,
    hasCombo,
    isRegionalTrack,
    isWealthy,
    lvlAvg,
    regionScale,
    scrutinyBand,
    sizeFactor
} from '../engine/tracks';
import { factoryUpkeep, regionUnitCost } from '../engine/finance';
import {
    hireBlocker,
    hireCost,
    salaryOf,
    skillName,
    skillOf,
    SKILLS,
    teamPayroll,
    TOP_SKILL,
    trainBlocker,
    trainCost,
    trainingLeft,
    HQ,
    layOffBlocker,
    severance,
    projectEta,
    teamProjects,
    teamKey,
    teamSize
} from '../engine/staff';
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
 * Tabs: Growth, Operations and Governance are built region by region, factories included.
 * Product is one company-wide team with no tabs.
 */
const tabs = computed(() => {
    if (props.dept === 'product') return [];
    const regions = presentMarkets(p.value).map((id) => ({ id, name: COUNTRY_BY_ID[id].name }));
    return regions;
});
/** The tab in view: the one asked for, else the region selected on the map, else home. */
const region = computed(() => {
    if (props.dept === 'product') return HQ;
    const ids = tabs.value.map((t) => t.id);
    if (ids.includes(game.deptRegion)) return game.deptRegion;
    if (game.selectedCountryId && ids.includes(game.selectedCountryId)) return game.selectedCountryId;
    return p.value.homeId;
});
/** Region id passed to the engine for regional tracks; undefined on a company-wide tab. */
const where = computed(() => (region.value === HQ ? undefined : region.value));
const key = computed(() => teamKey(props.dept, region.value));

/** The team behind this tab: how many people, what they cost, and what the next level up needs. */
const team = computed(() => {
    const size = teamSize(p.value, key.value);
    return {
        size,
        payroll: teamPayroll(p.value, key.value),
        skill: skillOf(p.value, key.value),
        skillName: skillName(skillOf(p.value, key.value)),
        salary: salaryOf(p.value, key.value),
        hireCost: hireCost(p.value, key.value),
        severance: severance(p.value, key.value),
        training: trainingLeft(p.value, key.value),
        next: skillOf(p.value, key.value) < TOP_SKILL ? SKILLS[skillOf(p.value, key.value) + 1] : null,
        trainCost: trainCost(p.value, key.value),
        trainBlocker: trainBlocker(p.value, key.value),
        running: teamProjects(p.value, key.value).length,
        each: Math.floor(size / Math.max(1, teamProjects(p.value, key.value).length)),
        hireBlocker: hireBlocker(p.value, key.value),
        layOffBlocker: layOffBlocker(p.value, key.value),
        overdrawn: p.value.funds[props.dept] < 0
    };
});

/**
 * The board: one chain of icons per track. A track starts as a single icon; the next level
 * only appears once the one before it has been started.
 */
const board = computed(() => {
    const w = where.value;
    // A regional tab lists the regional tracks; a company-wide tab the rest.
    const defs = TRACKS.filter(
        (t) =>
            t.dept === props.dept &&
            (props.dept === 'product' || isRegionalTrack(t) === !!w) &&
            !(t.id === 'emerging_ops' && w && isWealthy(COUNTRY_BY_ID[w]))
    );
    if (props.dept === 'operations' && w) defs.push(INITIATIVE_BY_ID.capacity);
    return defs.map((def) => {
        const owned = timesCompleted(p.value, def.id, w);
        const active = p.value.active.find(
            (a) => a.defId === def.id && a.countryId === (isRegionalTrack(def) ? w : undefined)
        );
        const count = def.levels?.length ?? 1;
        const nodes: Node[] = [];
        if (def.levels) {
            const last = Math.min(count - 1, owned + (active ? 1 : 0));
            for (let i = 0; i <= last; i++) {
                let state: NodeState;
                if (i < owned) state = 'owned';
                else if (i === owned && active) state = 'building';
                else if (i === owned) state = initiativeBlocker(p.value, def.id, where.value) ? 'blocked' : 'ready';
                else state = 'upcoming';
                nodes.push({
                    index: i,
                    state,
                    progress: state === 'building' ? 1 - active!.work / active!.total : 0
                });
            }
        } else {
            // Repeatable action (capacity): a single icon.
            const state: NodeState = active
                ? 'building'
                : initiativeBlocker(p.value, def.id, where.value)
                  ? 'blocked'
                  : 'ready';
            nodes.push({ index: 0, state, progress: active ? 1 - active.work / active.total : 0 });
        }
        const icon = TRACK_ICONS[def.id] ?? '•';
        return { def, icon, icons: LEVEL_ICONS[def.id] ?? [], owned, count, active, nodes };
    });
});

const selected = ref<{ id: InitiativeEffect; index: number } | null>(null);
watch(
    () => [props.dept, region.value],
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
        icon: lane.icons[node.index] ?? lane.icon,
        title: level ? `${def.name} · Level ${node.index + 1}` : def.name,
        name: level?.name ?? '',
        text: level?.desc ? `${level.desc} ${def.desc}` : def.desc,
        extra:
            def.id === 'capacity'
                ? `+${num(capacityAddition(p.value, where.value))} units a month in this region.`
                : '',
        cost: isNext
            ? initiativeCost(p.value, def.id, where.value)
            : level
              ? Math.round(
                    (level.cost *
                        (isRegionalTrack(def) && where.value ? regionScale(where.value) : sizeFactor(p.value))) /
                        1000
                ) * 1000
              : 0,
        months: isNext ? initiativeDuration(p.value, def.id, where.value) : (level?.duration ?? def.duration),
        blocker: node.state === 'blocked' ? initiativeBlocker(p.value, def.id, where.value) : '',
        monthsLeft: lane.active ? projectEta(p.value, lane.active) : 0,
        people: isNext ? actionPlan(p.value, def.id, where.value).people : (level?.people ?? def.people),
        planned: isNext ? actionPlan(p.value, def.id, where.value).months : (level?.duration ?? def.duration),
        slows: isNext ? team.value.running : 0,
        skillName: skillName(isNext ? actionPlan(p.value, def.id, where.value).skill : (level?.skill ?? def.skill)),
        upkeep: where.value ? Math.round(rate * COUNTRY_BY_ID[where.value].marketSize) : 0,
        times: def.levels ? 0 : lane.owned
    };
});

function pick(id: InitiativeEffect, index: number) {
    selected.value = { id, index };
}

function buy() {
    if (detail.value) game.command({ type: 'startInitiative', defId: detail.value.def.id, countryId: where.value });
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
            level: lvlAvg(p.value, k.track).toFixed(1).replace('.0', ''),
            trackName: INITIATIVE_BY_ID[k.track].name
        };
    })
);
const combos = computed(() =>
    COMBOS.filter((c) => c.dept === props.dept).map((c) => ({
        ...c,
        active: hasCombo(p.value, c.id, where.value),
        needsText: c.needs.map(([t, level]) => `${INITIATIVE_BY_ID[t].name} ${level}`).join(' + ')
    }))
);
const levelsOwned = computed(() => board.value.reduce((sum, l) => sum + (l.def.levels ? l.owned : 0), 0));
const levelsTotal = computed(() => board.value.reduce((sum, l) => sum + (l.def.levels?.length ?? 0), 0));
const regionName = computed(() => (where.value ? COUNTRY_BY_ID[where.value].name : ''));
const costUp = computed(() => Math.round((sizeFactor(p.value) - 1) * 100));

const POSITIONS: { id: PricePosition; name: string; note: string }[] = [
    { id: 'budget', name: 'Budget', note: '15% below what buyers expect. More buyers, thin margin.' },
    { id: 'standard', name: 'Standard', note: 'Priced at what local buyers expect.' },
    { id: 'premium', name: 'Premium', note: '15% above expectations. Fewer buyers, fat margin.' }
];
const position = computed(() => POSITIONS.find((x) => x.id === p.value.pricePosition)!);

/** The factory behind the region tab in view. */
const factory = computed(() => {
    const id = where.value ?? p.value.homeId;
    const m = p.value.markets[id];
    return {
        ...m,
        home: id === p.value.homeId,
        used: m.capacity ? m.produced / m.capacity : 0,
        unitCost: regionUnitCost(game.state!, p.value, id),
        upkeep: factoryUpkeep(p.value, id),
        short: Math.max(0, Math.floor(m.demand) - m.units)
    };
});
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

            <div v-if="tabs.length" class="region-tabs" role="tablist" aria-label="Region">
                <button
                    v-for="t in tabs"
                    :key="t.id"
                    role="tab"
                    :aria-selected="t.id === region"
                    :class="{ on: t.id === region }"
                    @click="game.deptRegion = t.id"
                >
                    {{ t.name }}
                </button>
            </div>

            <div class="budget-strip">
                <span>
                    Budget: <b :class="{ neg: p.funds[dept] < 0 }">{{ money(p.funds[dept]) }}</b> available ·
                    {{ Math.round(p.budgetShare[dept] * 100) }}% of gross margin
                </span>
                <button class="link" @click="game.panel = 'budget'">Adjust budgets</button>
            </div>

            <div class="team-strip">
                <span>
                    👥 {{ regionName || 'Company-wide' }} team: <b>{{ team.size }}</b> people ·
                    <b class="skill" :class="`s${team.skill}`"
                        >{{ '★'.repeat(team.skill + 1)
                        }}<span class="dim">{{ '★'.repeat(TOP_SKILL - team.skill) }}</span> {{ team.skillName }}</b
                    >
                    <template v-if="team.training && team.next">
                        (training to {{ team.next.name }}, {{ team.training }} mo left)</template
                    >
                    · payroll
                    <b>{{ money(team.payroll) }}/mo</b> ·
                    <template v-if="team.running">
                        {{ team.running }} {{ team.running === 1 ? 'project' : 'projects' }} running<template
                            v-if="team.running > 1"
                            >, {{ team.each }} people on each</template
                        >
                    </template>
                    <template v-else>idle</template>
                </span>
                <span class="team-buttons">
                    <button
                        v-if="team.next && !team.training"
                        class="btn small"
                        :disabled="!!team.trainBlocker"
                        :title="
                            team.trainBlocker ??
                            `Takes ${team.next.trainingMonths} months. Unlocks level ${team.skill + 2}. Pay then rises from ${money(team.salary)} to ${money(team.next.salaryPerMonth)} per person a month`
                        "
                        @click="game.command({ type: 'train', team: key })"
                    >
                        Train to {{ team.next.name }} ({{ money(team.trainCost) }})
                    </button>
                    <button
                        class="btn small"
                        :disabled="!!team.hireBlocker"
                        :title="
                            team.hireBlocker ??
                            `Recruiting costs ${money(team.hireCost)} from this fund, then ${money(RULES.staff.step * team.salary)}/mo more payroll`
                        "
                        @click="game.command({ type: 'hire', team: key })"
                    >
                        Hire {{ RULES.staff.step }} ({{ money(team.hireCost) }})
                    </button>
                    <button
                        class="btn small"
                        :disabled="!!team.layOffBlocker"
                        :title="
                            team.layOffBlocker ??
                            `Severance ${money(team.severance)} in cash, and the board will not like it`
                        "
                        @click="game.command({ type: 'layOff', team: key })"
                    >
                        Lay off {{ RULES.staff.step }}
                    </button>
                </span>
            </div>
            <p class="muted small team-note">
                <b>Skill</b> decides which levels this team can build:
                {{ SKILLS.map((k, i) => `${k.name} level ${i + 1}`).join(', ') }}. <b>Headcount</b> decides how fast:
                every action is planned for a crew and a time. More people than planned finish it sooner (up to
                {{ RULES.staff.maxSpeed }}× as fast). Projects running side by side share the team equally, up to
                {{ RULES.staff.maxParallel }} at once.
            </p>
            <p v-if="team.overdrawn" class="warn">
                ⚠ This department's fund is overdrawn by {{ money(-p.funds[dept]) }}: its share of gross margin does not
                cover the payroll of all its teams. Nothing new can be bought here until the fund recovers. Raise its
                budget share or shrink the team.
            </p>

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
                                · held down by {{ s.trackName }} (average level {{ s.level }} across your regions)</span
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
                    30+ lawsuits and investigations become possible · 60+ a standing penalty · 90+ a harsher one. Each
                    level of the matching track cuts the pressure by 25%, averaged across the regions you sell in.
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
                            <span class="ico">{{ lane.icons[n.index] ?? lane.icon }}</span>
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
                            Running cost: {{ money(detail.upkeep) }}/mo per level in this region.
                        </template>
                    </div>
                    <div class="detail-meta">
                        <template v-if="detail.node.state === 'owned'">✓ Owned</template>
                        <template v-else-if="detail.node.state === 'building'">
                            In progress — {{ detail.monthsLeft }} mo left
                        </template>
                        <template v-else>
                            {{ money(detail.cost) }} · {{ detail.skillName }} team · planned for
                            {{ detail.people }} people × {{ detail.planned }} mo
                            <b v-if="detail.node.state !== 'upcoming'"> · {{ detail.months }} mo with this team</b>
                            <template v-if="detail.slows && detail.node.state === 'ready'">
                                (shared with {{ detail.slows }} running, which will slow down)</template
                            >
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

            <details v-if="dept === 'operations'" class="more" open>
                <summary>
                    {{ regionName }} factory ·
                    <template v-if="factory.capacity">
                        {{ num(factory.capacity) }} units/mo · {{ pct(factory.used) }} used
                    </template>
                    <template v-else>none yet</template>
                    · unit cost ${{ factory.unitCost }}
                </summary>
                <div class="grid2">
                    <div class="stat">
                        <label>Made here last month</label><b>{{ num(factory.produced) }} units</b>
                    </div>
                    <div class="stat">
                        <label>Stock here</label><b>{{ num(factory.inventory) }} units</b>
                    </div>
                    <div class="stat">
                        <label>Factory upkeep</label><b>{{ money(factory.upkeep) }}/mo</b>
                    </div>
                    <div v-if="!factory.home" class="stat">
                        <label>Shipped in from home</label
                        ><b
                            >{{ num(factory.shipped) }} units ·
                            {{ money(factory.shipped * RULES.supply.shippingCostPerUnit) }}</b
                        >
                    </div>
                    <div class="stat">
                        <label>Demand here last month</label
                        ><b :class="{ neg: factory.short > 0 }"
                            >{{ num(factory.demand) }} wanted · {{ num(factory.units) }} sold</b
                        >
                    </div>
                </div>
                <p class="muted small">
                    Each region sells what its own factory makes. Demand it cannot meet is shipped from your home
                    region's spare stock at ${{ RULES.supply.shippingCostPerUnit }} a phone, if shipping is switched on
                    in that region's panel.
                </p>
            </details>

            <details v-if="dept === 'governance'" class="more">
                <summary>Treasury · cash {{ money(p.cash) }} · debt {{ money(p.debt) }} of {{ money(limit) }}</summary>
                <div class="grid2">
                    <div class="stat">
                        <label>Owed by customers</label><b>{{ money(p.receivables) }}</b>
                    </div>
                    <div class="stat">
                        <label>Collected each month</label><b>{{ pct(collectionRate(p)) }}</b>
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
                    <button class="btn" @click="game.panel = 'report'">Open dashboard</button>
                </div>
                <p class="muted small">
                    Interest {{ pct(annualInterestRate(p)) }} a year. The limit grows with revenue. Borrowing is not
                    paid from a department budget.
                </p>
            </details>

            <p class="muted small foot">
                Up to {{ RULES.staff.maxParallel }} projects at a time per team.
                <template v-if="where">
                    Levels here are priced for {{ regionName }} and work only in {{ regionName }}. Company-wide effects
                    of Governance use your average level across regions, rounded down.
                </template>
                <template v-else-if="costUp > 0">
                    Company-wide level prices are {{ costUp }}% higher because of the regions you sell in.
                </template>
                <template v-else
                    >Company-wide level prices rise {{ RULES.trackCostPerMarket * 100 }}% with each region you
                    add.</template
                >
            </p>
        </div>
    </div>
</template>
