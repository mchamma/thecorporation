<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import BudgetDialog from './components/BudgetDialog.vue';
import CeoDialog from './components/CeoDialog.vue';
import FirmDialog from './components/FirmDialog.vue';
import CountryPanel from './components/CountryPanel.vue';
import DepartmentPanel from './components/DepartmentPanel.vue';
import EventDialog from './components/EventDialog.vue';
import FinancePanel from './components/FinancePanel.vue';
import GameHud from './components/GameHud.vue';
import ShareDialog from './components/ShareDialog.vue';
import WarningDialog from './components/WarningDialog.vue';
import WorldMap from './components/WorldMap.vue';
import { COUNTRY_BY_ID } from './data/countries';
import { DEPTS, INITIATIVE_BY_ID } from './data/initiatives';
import { HOME_OPTIONS, RULES } from './industries/consumer-electronics';
import { alerts as alertsOf, type Alert } from './engine/alerts';
import { timesCompleted } from './engine/initiatives';
import { projectEta, skillOf, SKILLS, teamDept, teamRegion, TOP_SKILL } from './engine/staff';
import { useGameStore } from './stores/game';
import { dateLabel } from './utils/format';

const game = useGameStore();
const name = ref('');
const ceo = ref('');
const hq = ref(HOME_OPTIONS[0].countries[0]);
const homeRegion = computed(() => HOME_OPTIONS.find((h) => h.countries.includes(hq.value)) ?? HOME_OPTIONS[0]);

onMounted(() => game.checkSave());

const allNews = computed(() => (game.state ? [...game.state.log].reverse() : []));
const active = computed(() => game.player?.active ?? []);
/** Months left on a project at its team's current size and workload. */
function eta(a: (typeof active.value)[number]): string {
    const months = game.player ? projectEta(game.player, a) : 0;
    return Number.isFinite(months) ? `${months} mo` : 'stalled';
}
/** Teams being trained up a skill, shown alongside the projects. */
const trainings = computed(() => {
    const p = game.player;
    if (!p) return [];
    return Object.entries(p.training).map(([key, left]) => {
        const next = SKILLS[Math.min(TOP_SKILL, skillOf(p, key) + 1)];
        const dept = DEPTS.find((d) => d.id === teamDept(key))!;
        return {
            key,
            name: `${dept.name} training`,
            code: COUNTRY_BY_ID[teamRegion(key)]?.code ?? '',
            to: next.name,
            left,
            done: 1 - left / Math.max(1, next.trainingMonths)
        };
    });
});
/** Things going wrong that can still be acted on: orange while building up, red when about to bite. */
const alerts = computed(() => (game.state && game.player ? alertsOf(game.state, game.player) : []));
function openAlert(a: Alert) {
    const d = DEPTS.find((x) => x.id === a.panel);
    if (d) game.openDept(d.id, a.region ?? game.player!.homeId, a.focus);
    else game.panel = a.panel;
}
/** Tapping a running action opens the offer to bring a consulting firm in on it. */
function openProject(a: (typeof active.value)[number]) {
    game.firmUid = a.uid;
}
/** Cases waiting for an answer in Legal. */
const claimCount = computed(() => game.player?.claims?.length ?? 0);
const deptCount = (id: string) => active.value.filter((a) => INITIATIVE_BY_ID[a.defId].dept === id).length;
/** Name of a running project; tracks show the level being built. */
function projectName(a: { defId: keyof typeof INITIATIVE_BY_ID; countryId?: string }): string {
    const def = INITIATIVE_BY_ID[a.defId];
    const held = game.player ? timesCompleted(game.player, a.defId, a.countryId) : 0;
    if (a.defId === 'nextgen') return `Generation ${held + 2}`;
    return def.levels ? `${def.name} ${held + 1}` : def.name;
}
/**
 * The region the department menus act on: the one selected on the map if you sell there, else home.
 * Engineering is company-wide and run from headquarters, so its menu is hidden while another region is selected.
 */
const menuRegion = computed(() => {
    const p = game.player;
    const id = game.selectedCountryId;
    return p && id && p.markets[id]?.present ? id : (p?.homeId ?? '');
});
const menuDepts = computed(() => {
    const away = !!game.selectedCountryId && game.selectedCountryId !== game.player?.homeId;
    return DEPTS.filter((d) => d.id !== 'product' || !away);
});
/** Governance has two screens: Legal (the department's own entry) and Finance. */
const finance = computed(() => game.panel === 'finance');
const dept = computed(() => (finance.value ? 'governance' : (DEPTS.find((d) => d.id === game.panel)?.id ?? null)));
</script>

<template>
    <main v-if="!game.state" class="title">
        <div class="title-card">
            <p class="eyebrow">Browser prototype</p>
            <h1>The Corporation</h1>
            <p class="lead">
                You are the CEO of a young smartphone company. Build phones, win customers and expand across the world
                before the board runs out of patience.
            </p>
            <ul class="goals">
                <li>Grow the company and keep the board happy, or it will fire you</li>
                <li>Take it public on the stock exchange once it qualifies</li>
                <li>
                    Hold the share price at <b>${{ RULES.stock.target }}</b> or more for
                    <b>{{ RULES.stock.holdMonths }}</b> months, then keep going: $250, $500 and beyond
                </li>
                <li>
                    There is no deadline, but you start with nothing sold and ${{ (RULES.startCash / 1e6).toFixed(0) }}M
                    in the bank
                </li>
                <li>
                    You lose if you run out of cash, your shares become worthless, or rivals take
                    {{ Math.round(RULES.end.rivalShareOfSales * 100) }}% of all phones sold
                </li>
            </ul>
            <label>
                Your name
                <input v-model="ceo" maxlength="24" placeholder="Chief Executive Officer" autocomplete="name" />
            </label>
            <label>
                Company name
                <input v-model="name" maxlength="24" placeholder="Your Corporation" />
            </label>
            <label>
                Headquarters
                <select v-model="hq">
                    <optgroup v-for="h in HOME_OPTIONS" :key="h.id" :label="COUNTRY_BY_ID[h.id].name">
                        <option v-for="c in h.countries" :key="c" :value="c">{{ c }}</option>
                    </optgroup>
                </select>
            </label>
            <p class="muted small">Your home market is the whole region: {{ homeRegion.label }}.</p>
            <div class="row">
                <button class="btn primary big" @click="game.newGame(homeRegion.id, name, hq, ceo)">
                    Start new game
                </button>
                <button v-if="game.hasSave" class="btn big" @click="game.continueGame()">Continue</button>
            </div>
            <p class="muted small">
                Click a region on the map to act there. Drag to pan, scroll or pinch to zoom. The game starts paused.
            </p>
        </div>
    </main>

    <div v-else class="game">
        <WorldMap />
        <GameHud />

        <nav class="depts" :class="{ over: !!dept }" aria-label="Departments">
            <button
                v-for="d in menuDepts"
                :key="d.id"
                :class="{ on: game.panel === d.id }"
                @click="game.openDept(d.id, menuRegion)"
            >
                <span class="ico">{{ d.icon }}</span>
                <span class="lbl">{{ d.id === 'governance' ? 'Legal' : d.name }}</span>
                <span
                    v-if="d.id === 'governance' && claimCount"
                    class="badge alert"
                    :aria-label="`${claimCount} cases to answer`"
                    >⚖ {{ claimCount }}</span
                >
                <span v-else-if="deptCount(d.id)" class="badge">{{ deptCount(d.id) }}</span>
            </button>
            <button :class="{ on: finance }" @click="game.panel = 'finance'">
                <span class="ico">🏦</span>
                <span class="lbl">Finance</span>
            </button>
        </nav>

        <section
            v-if="active.length || trainings.length || alerts.length"
            class="feed"
            :class="{ 'has-alerts': alerts.length }"
            aria-label="Warnings and projects in progress"
        >
            <div class="projects">
                <button v-for="w in alerts" :key="w.key" class="proj alert" :class="w.tone" @click="openAlert(w)">
                    <span class="grow">{{ w.icon }} {{ w.title }}</span>
                    <span class="when">{{ w.note }}</span>
                    <span class="progress"><i :style="{ width: w.progress * 100 + '%' }"></i></span>
                </button>
                <button v-for="a in active" :key="a.uid" class="proj tap" @click="openProject(a)">
                    <span class="grow">
                        {{ projectName(a) }}<template v-if="a.firm"> 🏢</template>
                        <template v-if="a.countryId"> · {{ COUNTRY_BY_ID[a.countryId].code }}</template>
                    </span>
                    <span class="muted">{{ eta(a) }}</span>
                    <span class="progress"><i :style="{ width: (1 - a.work / a.total) * 100 + '%' }"></i></span>
                </button>
                <div v-for="t in trainings" :key="t.key" class="proj" :title="`Training to ${t.to}`">
                    <span class="grow">
                        🎓 {{ t.name }}
                        <template v-if="t.code"> · {{ t.code }}</template>
                    </span>
                    <span class="muted">{{ t.left }} mo</span>
                    <span class="progress"><i :style="{ width: t.done * 100 + '%' }"></i></span>
                </div>
            </div>
        </section>

        <CountryPanel />
        <DepartmentPanel v-if="dept" :dept="dept" :finance="finance" />
        <BudgetDialog v-if="game.state.status === 'playing' && (game.state.budgetDue || game.panel === 'budget')" />
        <EventDialog />
        <WarningDialog />
        <FinancePanel v-if="game.panel === 'report'" />
        <ShareDialog v-if="game.panel === 'share'" />
        <CeoDialog v-if="game.panel === 'ceo'" />
        <FirmDialog v-if="game.firmUid !== null" />

        <div v-if="game.panel === 'news'" class="modal-back" @click.self="game.panel = null">
            <div class="modal" role="dialog" aria-label="News">
                <header>
                    <h2>📰 News</h2>
                    <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
                </header>
                <div v-for="(e, i) in allNews" :key="i" class="news static" :class="e.kind">
                    <b>{{ dateLabel(e.month) }} — {{ e.title }}</b>
                    <span>{{ e.text }}</span>
                </div>
            </div>
        </div>

        <div v-if="game.speed === 0 && !game.blocked" class="paused">Paused — set a speed to run time</div>
        <div v-if="game.toast" class="toast" role="status">{{ game.toast }}</div>
    </div>
</template>
