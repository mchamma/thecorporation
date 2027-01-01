<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import BudgetDialog from './components/BudgetDialog.vue';
import CeoDialog from './components/CeoDialog.vue';
import FirmDialog from './components/FirmDialog.vue';
import ProjectsPanel from './components/ProjectsPanel.vue';
import CountryPanel from './components/CountryPanel.vue';
import DepartmentPanel from './components/DepartmentPanel.vue';
import EventDialog from './components/EventDialog.vue';
import FinancePanel from './components/FinancePanel.vue';
import GameHud from './components/GameHud.vue';
import ShareDialog from './components/ShareDialog.vue';
import WarningDialog from './components/WarningDialog.vue';
import WorldMap from './components/WorldMap.vue';
import { COUNTRIES, COUNTRY_BY_ID } from './data/countries';
import { DEPTS, INITIATIVE_BY_ID } from './data/initiatives';
import { HOME_OPTIONS, RULES } from './industries/consumer-electronics';
import { alerts as alertsOf, type Alert } from './engine/alerts';
import { timesCompleted } from './engine/initiatives';
import { isMemo, NEWS_CATS, newsCat } from './engine/news';
import type { MemoLink, NewsCat } from './engine/types';
import { fightOdds, lossBill, SCRUTINY_KINDS } from './engine/scrutiny';
import { isFinanceTeam, projectEta, skillOf, SKILLS, teamDept, teamRegion, TOP_SKILL } from './engine/staff';
import { useGameStore } from './stores/game';
import { dateLabel, money } from './utils/format';

const game = useGameStore();
const name = ref('');
const ceo = ref('');
const hq = ref(HOME_OPTIONS[0].countries[0]);
const homeRegion = computed(() => HOME_OPTIONS.find((h) => h.countries.includes(hq.value)) ?? HOME_OPTIONS[0]);

onMounted(() => game.checkSave());

/** Which kind of news is on show; empty shows all of it. */
const newsFilter = ref<NewsCat | ''>('');
const allNews = computed(() =>
    game.state ? [...game.state.log].reverse().map((e) => ({ ...e, cat: newsCat(e) })) : []
);
/** The News and the Memos are two screens over the same record: memos are what is written to the CEO. */
const memosOpen = computed(() => game.panel === 'memos');
const feedCats = computed(() => NEWS_CATS.filter((c) => isMemo(c.id) === memosOpen.value));
const feedNews = computed(() => allNews.value.filter((e) => isMemo(e.cat) === memosOpen.value));
const shownNews = computed(() => feedNews.value.filter((e) => !newsFilter.value || e.cat === newsFilter.value));
/** Memos that have arrived since the Memos were last open: the count on the Memos tile. */
const memos = computed(() => allNews.value.filter((e) => isMemo(e.cat)));
/** How far the memos have been read: the month of the newest one seen, and how many of that month's. Old memos expire, so a plain count would drift. */
const memosSeen = ref({ month: -1, n: 0 });
const inMonth = (month: number) => memos.value.filter((e) => e.month === month).length;
const unreadMemos = computed(
    () =>
        memos.value.filter((e) => e.month > memosSeen.value.month).length +
        Math.max(0, inMonth(memosSeen.value.month) - memosSeen.value.n)
);
watch(
    () => [game.panel, memos.value.length, !!game.state, game.state?.month] as const,
    ([panel, , playing], old) => {
        // Everything already in a game that has just been opened counts as read, and so does whatever is on screen.
        if (panel === 'memos' || (playing && !old?.[2])) {
            const month = memos.value[0]?.month ?? -1;
            memosSeen.value = { month, n: inMonth(month) };
        }
        if (panel !== old?.[0]) newsFilter.value = '';
    },
    { immediate: true }
);
/** A memo's button: open the screen its writer points at. */
function follow(go: MemoLink) {
    if (go.panel === 'projects') {
        game.entryRegion = go.region ?? null;
        game.panel = 'projects';
    } else if (go.panel === 'finance' || go.panel === 'budget' || go.panel === 'report' || go.panel === 'news') {
        game.focus = go.tile ?? '';
        // The cases: major ones are in the Memos, the rest in the News.
        if (go.panel === 'news') game.panel = majorCount.value ? 'memos' : 'news';
        else game.panel = go.panel;
    } else game.openDept(go.panel, go.region ?? game.player!.homeId, go.tile ?? '');
}
const newsCount = (cat: NewsCat) => allNews.value.filter((e) => e.cat === cat).length;
const catOf = (cat: NewsCat) => NEWS_CATS.find((c) => c.id === cat)!;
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
            name: `${isFinanceTeam(key) ? 'Finance' : dept.name} training`,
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
/** Cases waiting for an answer: minor ones are counted on the News tile, major ones on the Memos tile. */
const majorCount = computed(() => game.player?.claims?.filter((c) => c.major).length ?? 0);
const minorCount = computed(() => (game.player?.claims?.length ?? 0) - majorCount.value);
const memoAlerts = computed(() => unreadMemos.value + majorCount.value);
/** Cases waiting for an answer, shown at the top of the News with what can be done about each. */
const claims = computed(() => {
    const p = game.player;
    if (!p) return [];
    // The ones that matter most first.
    return [...(p.claims ?? [])]
        .sort((a, b) => Number(!!b.major) - Number(!!a.major) || a.left - b.left)
        .map((c) => ({
            ...c,
            icon: SCRUTINY_KINDS.find((k) => k.id === c.kind)!.icon,
            // Where the case is: its region, or the whole company for one that names none.
            where: COUNTRIES.some((k) => c.title.includes(k.name))
                ? ''
                : c.countryId
                  ? COUNTRY_BY_ID[c.countryId].name
                  : 'Company-wide',
            odds: Math.round(fightOdds(p, c.kind, c.countryId) * 100),
            loss: lossBill(c.amount)
        }));
});
/** The cases on show: major ones in the Memos, minor ones in the News. */
const shownClaims = computed(() => claims.value.filter((c) => !!c.major === memosOpen.value));
function answerClaim(uid: number, settle: boolean) {
    game.command({ type: 'answerClaim', uid, settle });
}
function openClaim(c: { uid: number; countryId?: string }) {
    game.openDept('governance', c.countryId ?? game.player!.homeId, `claim:${c.uid}`);
}
const deptCount = (id: string) => active.value.filter((a) => INITIATIVE_BY_ID[a.defId].dept === id).length;
/** Name of a running project; tracks show the level being built. */
function projectName(a: { defId: keyof typeof INITIATIVE_BY_ID; countryId?: string }): string {
    const def = INITIATIVE_BY_ID[a.defId];
    const held = game.player ? timesCompleted(game.player, a.defId, a.countryId) : 0;
    if (a.defId === 'nextgen') return `Generation ${held + 2}`;
    // Audit's levels are things in their own right (an ERP system, internal controls): show the thing, not a number.
    if (a.defId === 'audit' && def.levels?.[held]) return def.levels[held].name;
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
                    There is no deadline, but you start with nothing sold and ${{
                        (RULES.playerCash.normal / 1e6).toFixed(0)
                    }}M in the bank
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
                <!-- Cases to answer are flagged on the News tile only; the Legal docket still lists them. -->
                <span v-if="deptCount(d.id)" class="badge">{{ deptCount(d.id) }}</span>
            </button>
            <button :class="{ on: finance }" @click="game.panel = 'finance'">
                <span class="ico">🏦</span>
                <span class="lbl">Finance</span>
            </button>
            <button :class="{ on: game.panel === 'memos' }" @click="game.panel = 'memos'">
                <span class="ico">✉️</span>
                <span class="lbl">Memos</span>
                <span
                    v-if="memoAlerts"
                    class="badge alert"
                    :aria-label="`${unreadMemos} new memos, ${majorCount} major lawsuits to answer`"
                    >{{ majorCount ? '⚠ ' : '' }}{{ memoAlerts }}</span
                >
            </button>
            <button :class="{ on: game.panel === 'news' }" @click="game.panel = 'news'">
                <span class="ico">📰</span>
                <span class="lbl">News</span>
                <span v-if="minorCount" class="badge alert" :aria-label="`${minorCount} lawsuits to answer`"
                    >⚠ {{ minorCount }}</span
                >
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
                        {{ projectName(a) }}<template v-if="a.firm"> 🏢</template
                        ><template v-else-if="a.pitch"> 🏷</template>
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
        <ProjectsPanel v-if="game.panel === 'projects'" />
        <FirmDialog v-if="game.firmUid !== null" />

        <div v-if="game.panel === 'news' || memosOpen" class="modal-back" @click.self="game.panel = null">
            <div class="modal" role="dialog" :aria-label="memosOpen ? 'Memos' : 'News'">
                <header>
                    <h2>{{ memosOpen ? '✉️ Memos' : '📰 News' }}</h2>
                    <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
                </header>
                <div class="news-filter" role="tablist" aria-label="Kind of news">
                    <button
                        role="tab"
                        :aria-selected="!newsFilter"
                        :class="{ on: !newsFilter }"
                        @click="newsFilter = ''"
                    >
                        All
                    </button>
                    <button
                        v-for="c in feedCats"
                        :key="c.id"
                        role="tab"
                        :aria-selected="newsFilter === c.id"
                        :class="{ on: newsFilter === c.id }"
                        @click="newsFilter = c.id"
                    >
                        {{ c.icon }} {{ c.name }} <small>{{ newsCount(c.id) }}</small>
                    </button>
                </div>
                <section
                    v-if="shownClaims.length && (!newsFilter || newsFilter === (memosOpen ? 'legal' : 'external'))"
                    class="news-cases"
                    aria-label="Cases to answer"
                >
                    <h3>⚠ Lawsuits to answer</h3>
                    <div
                        v-for="c in shownClaims"
                        :key="c.uid"
                        class="news static case"
                        :class="{ major: c.major, last: c.left <= 1 }"
                    >
                        <b>
                            <span class="tag">{{ c.major ? 'Major' : 'Minor' }}</span>
                            {{ c.icon }} {{ c.title }}<template v-if="c.where"> · {{ c.where }}</template>
                        </b>
                        <span>{{ c.text }}</span>
                        <span class="muted small">
                            Answer within {{ c.left }} mo, or your lawyers settle it. Contesting takes
                            {{ RULES.scrutiny.caseMonths }} months and costs {{ money(c.loss) }} if you lose.
                        </span>
                        <div class="row">
                            <button
                                class="btn primary two-line"
                                :disabled="game.state.status !== 'playing'"
                                @click="answerClaim(c.uid, true)"
                            >
                                {{ c.settle }}<small>{{ money(c.amount) }}</small>
                            </button>
                            <button
                                class="btn two-line"
                                :disabled="game.state.status !== 'playing'"
                                @click="answerClaim(c.uid, false)"
                            >
                                {{ c.fight }}<small>{{ c.odds }}% chance</small>
                            </button>
                            <button class="btn" @click="openClaim(c)">Details</button>
                        </div>
                    </div>
                </section>
                <p v-if="!shownNews.length" class="muted small">Nothing of this kind yet.</p>
                <div v-for="(e, i) in shownNews" :key="i" class="news static" :class="e.kind">
                    <small class="cat"
                        >{{ catOf(e.cat).icon }} {{ catOf(e.cat).name }} · {{ dateLabel(e.month) }}</small
                    >
                    <b>{{ e.title }}</b>
                    <span>{{ e.text }}</span>
                    <small v-if="e.from" class="from">— {{ e.from }}</small>
                    <button v-if="e.go" class="btn memo-go" @click="follow(e.go)">{{ e.go.label }} ›</button>
                </div>
            </div>
        </div>

        <div v-if="game.speed === 0 && !game.blocked" class="paused">Paused — set a speed to run time</div>
        <div v-if="game.toast" class="toast" role="status">{{ game.toast }}</div>
    </div>
</template>
