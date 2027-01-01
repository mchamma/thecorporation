<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRIES } from '../data/countries';
import { shareStanding } from '../engine/scoring';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { num, pct } from '../utils/format';

/** Last month's phone sales worldwide, company by company, with everyone who bought elsewhere or not at all. */
const game = useGameStore();

const rows = computed(() => {
    const state = game.state!;
    let market = 0;
    for (const c of COUNTRIES) market += state.demand[c.id] ?? 0;
    const companies = state.companies.map((c) => {
        let units = 0;
        let regions = 0;
        for (const k of COUNTRIES) {
            units += c.markets[k.id].units;
            if (c.markets[k.id].present) regions += 1;
        }
        return {
            key: c.id,
            name: c.isPlayer ? `${c.name} (you)` : c.name,
            you: c.isPlayer,
            color: '#' + c.color.toString(16).padStart(6, '0'),
            units,
            note: c.bankrupt ? 'Out of business' : `${regions} of ${COUNTRIES.length} regions`
        };
    });
    const sold = companies.reduce((sum, c) => sum + c.units, 0);
    const list = companies
        .map((c) => ({ ...c, share: market > 0 ? c.units / market : 0 }))
        .sort((a, b) => b.units - a.units);
    const rest = Math.max(0, market - sold);
    return { list, rest, restShare: market > 0 ? rest / market : 0, market, sold };
});
const standing = computed(() => shareStanding(game.state!));
</script>

<template>
    <div class="modal-back" @click.self="game.panel = null">
        <div class="modal share-dialog" role="dialog" aria-label="Global share by company">
            <header>
                <h2>🌍 Global share</h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>
            <p class="muted small">
                Phones sold last month as a share of everyone in the market for one, across all
                {{ COUNTRIES.length }} regions.
            </p>
            <ul class="share-rows">
                <li v-for="c in rows.list" :key="c.key" :class="{ you: c.you }">
                    <div class="top">
                        <span class="dot" :style="{ background: c.color }"></span>
                        <b>{{ c.name }}</b>
                        <span v-if="c.you" class="chip" :class="'tone-' + standing.tone">{{ standing.label }}</span>
                        <span class="value">{{ pct(c.share, 1) }}</span>
                    </div>
                    <div class="bar"><i :style="{ width: c.share * 100 + '%', background: c.color }"></i></div>
                    <div class="muted small">{{ num(c.units) }} phones · {{ c.note }}</div>
                </li>
                <li class="rest">
                    <div class="top">
                        <span class="dot"></span>
                        <b>Local brands &amp; non-buyers</b>
                        <span class="value">{{ pct(rows.restShare, 1) }}</span>
                    </div>
                    <div class="bar"><i :style="{ width: rows.restShare * 100 + '%' }"></i></div>
                    <div class="muted small">{{ num(rows.rest) }} buyers you and your rivals have not won yet</div>
                </li>
            </ul>
            <ul class="share-key muted small">
                <li><span class="swatch tone-good"></span>Green: at least a third of the three companies' sales</li>
                <li><span class="swatch tone-warn"></span>Yellow: behind your rivals</li>
                <li>
                    <span class="swatch tone-bad"></span>Red: rivals above {{ pct(RULES.end.rivalShareWarning) }}, from
                    a year before that can end the game
                </li>
                <li><span class="swatch tone-neutral"></span>Grey: first two years, or nothing sold yet</li>
            </ul>
            <p v-if="rows.sold > 0" class="muted small">
                Among the three companies alone, your rivals made {{ pct(standing.rivals) }} of the sales. The game is
                lost if that stays above {{ pct(RULES.end.rivalShareOfSales) }} for
                {{ RULES.end.rivalShareMonths }} months from year
                {{ Math.floor(RULES.end.rivalShareFromMonth / 12) + 1 }}.
            </p>
        </div>
    </div>
</template>
