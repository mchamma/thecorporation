<script setup lang="ts">
import { computed } from 'vue';
import { MOODS, moodIndex } from '../engine/board';
import { shareStanding } from '../engine/scoring';
import { BAND_NAMES, SCRUTINY_KINDS } from '../engine/scrutiny';
import { musicOn, toggleMusic } from '../services/music';
import { scrutinyBand } from '../engine/tracks';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { dateLabel, money, pct } from '../utils/format';

const game = useGameStore();
const p = computed(() => game.player!);
const o = computed(() => game.objectives!);
/** The worst of the three scrutiny meters. */
const worst = computed(() => {
    const top = [...SCRUTINY_KINDS].sort((a, b) => p.value.scrutiny[b.id] - p.value.scrutiny[a.id])[0];
    const band = scrutinyBand(p.value, top.id);
    return { name: top.name, value: Math.round(p.value.scrutiny[top.id]), band, bandName: BAND_NAMES[band] };
});
const mood = computed(() => MOODS[moodIndex(game.state!.board.sentiment)]);
const elapsed = computed(() => {
    const m = game.state!.month;
    return `Year ${Math.floor(m / 12) + 1} · month ${(m % 12) + 1}`;
});
const standing = computed(() => shareStanding(game.state!));
const SPEEDS = [
    { v: 0, label: '⏸', aria: 'Pause' },
    { v: 1, label: '1×', aria: 'Normal speed' },
    { v: 2, label: '2×', aria: 'Double speed' },
    { v: 4, label: '4×', aria: 'Four times speed' }
];
</script>

<template>
    <header class="hud">
        <div class="hud-kpis">
            <div class="kpi date">
                <label>{{ elapsed }}</label>
                <b>{{ dateLabel(game.state!.month) }}</b>
                <span class="tick"><i :style="{ width: game.monthProgress * 100 + '%' }"></i></span>
            </div>
            <div class="kpi">
                <label>Cash</label><b :class="{ neg: p.cash < 500_000 }">{{ money(p.cash) }}</b>
            </div>
            <button
                class="kpi scrutiny-kpi"
                :class="'band' + worst.band"
                :title="`Highest scrutiny: ${worst.name}. Open Governance.`"
                @click="game.panel = 'governance'"
            >
                <label>Scrutiny</label>
                <b
                    >{{ worst.value }} <small>{{ worst.bandName }}</small></b
                >
            </button>
            <button
                class="kpi board-kpi"
                :title="`The board is ${mood.name.toLowerCase()}. Open the dashboard.`"
                @click="game.panel = 'report'"
            >
                <label>Board</label>
                <b
                    ><span class="face">{{ mood.face }}</span> <small>{{ mood.name }}</small></b
                >
            </button>
            <button
                class="kpi goal stock-kpi"
                :class="{ met: o.priceMet }"
                :title="
                    o.listed
                        ? 'Listed share price. Open the dashboard.'
                        : 'Private valuation per share. Open the dashboard.'
                "
                @click="game.panel = 'report'"
            >
                <label>Share price {{ o.priceMet ? '✓' : '' }} · {{ o.listed ? 'listed' : 'private' }}</label>
                <b
                    >${{ o.price.toFixed(2) }} <small>/ ${{ RULES.stock.target }}</small></b
                >
            </button>
            <button
                class="kpi share-kpi"
                :title="`Your share of the world market: ${standing.label.toLowerCase()}. Open the breakdown by company.`"
                @click="game.panel = 'share'"
            >
                <label>Global share ›</label>
                <b :class="'tone-' + standing.tone">{{ pct(o.share, 1) }}</b>
            </button>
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
            <button class="btn" @click="game.panel = 'report'">Dashboard</button>
            <button class="btn" @click="game.panel = 'news'">News</button>
            <button
                class="btn music"
                :class="{ off: !musicOn }"
                :aria-pressed="musicOn"
                :title="musicOn ? 'Music on. Click to turn it off.' : 'Music off. Click to turn it on.'"
                @click="toggleMusic()"
            >
                ♪
            </button>
            <button class="btn wide-only" @click="game.save()">Save</button>
            <button class="btn" title="Save and return to the title screen" @click="game.quit()">Menu</button>
        </div>
    </header>
</template>
