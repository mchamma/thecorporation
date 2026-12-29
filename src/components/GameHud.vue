<script setup lang="ts">
import { computed } from 'vue';
import { localProjectsRunning, marketingCost } from '../engine/market';
import { BAND_NAMES, SCRUTINY_KINDS } from '../engine/scrutiny';
import { scrutinyBand } from '../engine/tracks';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { dateLabel, money, pct } from '../utils/format';

const game = useGameStore();
const p = computed(() => game.player!);
const o = computed(() => game.objectives!);
const boosts = computed(() => localProjectsRunning(p.value));
/** The worst of the three scrutiny meters. */
const worst = computed(() => {
    const top = [...SCRUTINY_KINDS].sort((a, b) => p.value.scrutiny[b.id] - p.value.scrutiny[a.id])[0];
    const band = scrutinyBand(p.value, top.id);
    return { name: top.name, value: Math.round(p.value.scrutiny[top.id]), band, bandName: BAND_NAMES[band] };
});
const monthsLeft = computed(() => RULES.totalMonths - game.state!.month);
const SPEEDS = [
    { v: 0, label: '⏸', aria: 'Pause' },
    { v: 1, label: '1×', aria: 'Normal speed' },
    { v: 2, label: '2×', aria: 'Double speed' }
];
</script>

<template>
    <header class="hud">
        <div class="hud-kpis">
            <div class="kpi date">
                <label>{{ monthsLeft }} months left</label>
                <b>{{ dateLabel(game.state!.month) }}</b>
                <span class="tick"><i :style="{ width: game.monthProgress * 100 + '%' }"></i></span>
            </div>
            <div class="kpi">
                <label>Cash</label><b :class="{ neg: p.cash < 500_000 }">{{ money(p.cash) }}</b>
            </div>
            <div class="kpi">
                <label>Revenue / mo</label><b>{{ money(p.last.revenue) }}</b>
            </div>
            <div class="kpi">
                <label>Profit / mo</label><b :class="{ neg: p.last.profit < 0 }">{{ money(p.last.profit) }}</b>
            </div>
            <div class="kpi">
                <label>Advertising / mo</label
                ><b :class="{ neg: p.marketingPaused }">{{
                    p.marketingPaused ? 'On hold' : money(marketingCost(p))
                }}</b>
            </div>
            <div class="kpi">
                <label>Local projects</label>
                <b
                    >{{ boosts }} <small>/ {{ RULES.maxLocalProjects }}</small></b
                >
            </div>
            <button
                class="kpi scrutiny-kpi"
                :class="'band' + worst.band"
                :title="`Highest scrutiny: ${worst.name}. Open Governance.`"
                @click="game.panel = 'governance'"
            >
                <label>Scrutiny · {{ worst.name }}</label>
                <b
                    >{{ worst.value }} <small>{{ worst.bandName }}</small></b
                >
            </button>
            <div class="kpi goal" :class="{ met: o.shareMet }">
                <label>Global share {{ o.shareMet ? '✓' : '' }}</label>
                <b
                    >{{ pct(o.share, 1) }} <small>/ {{ pct(RULES.victoryShare) }}</small></b
                >
            </div>
            <div class="kpi goal" :class="{ met: o.marketsMet }">
                <label>Markets {{ o.marketsMet ? '✓' : '' }}</label>
                <b
                    >{{ o.markets }} <small>/ {{ RULES.victoryMarkets }}</small></b
                >
            </div>
            <div class="kpi goal" :class="{ met: o.streakMet }">
                <label>Profitable months {{ o.streakMet ? '✓' : '' }}</label>
                <b
                    >{{ Math.min(o.streak, RULES.victoryStreak) }} <small>/ {{ RULES.victoryStreak }}</small></b
                >
            </div>
        </div>

        <div class="hud-controls">
            <div class="seg" role="group" aria-label="Game speed">
                <button
                    v-for="s in SPEEDS"
                    :key="s.v"
                    :class="{ on: game.speed === s.v }"
                    :aria-label="s.aria"
                    @click="game.setSpeed(s.v)"
                >
                    {{ s.label }}
                </button>
            </div>
            <button class="btn" @click="game.panel = 'report'">Report</button>
            <button class="btn" @click="game.panel = 'news'">News</button>
            <button class="btn wide-only" @click="game.save()">Save</button>
            <button class="btn" title="Save and return to the title screen" @click="game.quit()">Menu</button>
        </div>
    </header>
</template>
