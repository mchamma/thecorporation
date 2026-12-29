<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import BudgetDialog from './components/BudgetDialog.vue';
import CountryPanel from './components/CountryPanel.vue';
import DepartmentPanel from './components/DepartmentPanel.vue';
import EventDialog from './components/EventDialog.vue';
import FinancePanel from './components/FinancePanel.vue';
import GameHud from './components/GameHud.vue';
import LocalActionsPanel from './components/LocalActionsPanel.vue';
import WorldMap from './components/WorldMap.vue';
import { COUNTRY_BY_ID } from './data/countries';
import { LOCAL_ACTION_IDS, DEPTS, INITIATIVE_BY_ID } from './data/initiatives';
import { HOME_OPTIONS, RULES } from './industries/consumer-electronics';
import { useGameStore } from './stores/game';
import { dateLabel, pct } from './utils/format';

const game = useGameStore();
const name = ref('');
const home = ref(HOME_OPTIONS[0].id);

onMounted(() => game.checkSave());

const allNews = computed(() => (game.state ? [...game.state.log].reverse() : []));
const active = computed(() => game.player?.active ?? []);
// Local boosts are tracked by the slots counter, so the department badges only count global projects.
const deptCount = (id: string) =>
    active.value.filter((a) => INITIATIVE_BY_ID[a.defId].dept === id && !LOCAL_ACTION_IDS.includes(a.defId)).length;
/** Name of a running project; tracks show the level being built. */
function projectName(a: { defId: keyof typeof INITIATIVE_BY_ID }): string {
    const def = INITIATIVE_BY_ID[a.defId];
    return def.levels ? `${def.name} ${(game.player?.completed[a.defId] ?? 0) + 1}` : def.name;
}
const dept = computed(() => DEPTS.find((d) => d.id === game.panel)?.id ?? null);
</script>

<template>
    <main v-if="!game.state" class="title">
        <div class="title-card">
            <p class="eyebrow">Browser prototype</p>
            <h1>Corporate Inc.</h1>
            <p class="lead">
                You are the CEO of a young smartphone company. Build phones, win customers and expand across the world
                before the board runs out of patience.
            </p>
            <ul class="goals">
                <li>
                    Reach <b>{{ pct(RULES.victoryShare) }}</b> global market share
                </li>
                <li>
                    Sell in <b>{{ RULES.victoryMarkets }}</b> markets
                </li>
                <li>
                    Stay profitable and cash-positive for <b>{{ RULES.victoryStreak }}</b> months in a row
                </li>
                <li>
                    All within <b>{{ RULES.totalMonths / 12 }}</b> years — and never run out of cash
                </li>
            </ul>
            <label>
                Company name
                <input v-model="name" maxlength="24" placeholder="Your Corporation" />
            </label>
            <label>
                Home market
                <select v-model="home">
                    <option v-for="h in HOME_OPTIONS" :key="h.id" :value="h.id">{{ h.label }}</option>
                </select>
            </label>
            <div class="row">
                <button class="btn primary big" @click="game.newGame(home, name)">Start new game</button>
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

        <nav class="depts" aria-label="Departments">
            <button v-for="d in DEPTS" :key="d.id" :class="{ on: game.panel === d.id }" @click="game.panel = d.id">
                <span class="ico">{{ d.icon }}</span>
                <span class="lbl">{{ d.name }}</span>
                <span v-if="deptCount(d.id)" class="badge">{{ deptCount(d.id) }}</span>
            </button>
        </nav>

        <section v-if="active.length" class="feed" aria-label="Projects in progress">
            <div class="projects">
                <div v-for="a in active" :key="a.uid" class="proj">
                    <span class="grow">
                        {{ projectName(a) }}
                        <template v-if="a.countryId"> · {{ COUNTRY_BY_ID[a.countryId].code }}</template>
                    </span>
                    <span class="muted">{{ a.monthsLeft }} mo</span>
                    <span class="progress"><i :style="{ width: (1 - a.monthsLeft / a.total) * 100 + '%' }"></i></span>
                </div>
            </div>
        </section>

        <CountryPanel />
        <DepartmentPanel v-if="dept" :dept="dept" />
        <LocalActionsPanel v-if="game.panel === 'local'" />
        <BudgetDialog v-if="game.state.status === 'playing' && (game.state.budgetDue || game.panel === 'budget')" />
        <EventDialog />
        <FinancePanel v-if="game.panel === 'report'" />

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
