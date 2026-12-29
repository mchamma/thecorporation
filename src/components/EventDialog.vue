<script setup lang="ts">
import { computed } from 'vue';
import { finalScore } from '../engine/scoring';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money, pct } from '../utils/format';

const game = useGameStore();
const s = computed(() => game.state!);
const pending = computed(() => s.value.pending);
const over = computed(() => s.value.status !== 'playing');
const o = computed(() => game.objectives!);
</script>

<template>
    <div v-if="pending || over" class="modal-back">
        <div v-if="over" class="modal narrow" role="alertdialog" aria-label="Game over">
            <h2>{{ s.status === 'won' ? '🏆 Victory' : '📉 Game over' }}</h2>
            <p>{{ s.endReason }}</p>
            <div class="grid2 card">
                <div class="stat">
                    <label>Global share</label><b>{{ pct(o.share, 1) }}</b>
                </div>
                <div class="stat">
                    <label>Markets</label><b>{{ o.markets }}</b>
                </div>
                <div class="stat">
                    <label>Cash</label><b>{{ money(game.player!.cash) }}</b>
                </div>
                <div class="stat">
                    <label>Score</label><b>{{ finalScore(s).toLocaleString('en-US') }}</b>
                </div>
            </div>
            <div class="row">
                <button class="btn primary" @click="game.abandon()">New game</button>
                <button class="btn" @click="game.panel = 'report'">View report</button>
            </div>
        </div>

        <div v-else-if="pending" class="modal narrow" role="alertdialog" :aria-label="pending.title">
            <h2>{{ pending.title }}</h2>
            <p>{{ pending.text }}</p>
            <button
                v-for="(opt, i) in pending.options"
                :key="i"
                class="choice"
                @click="game.command({ type: 'resolveDecision', option: i })"
            >
                <b>{{ opt.label }}</b>
                <span>{{ opt.desc }}</span>
            </button>
            <p class="muted small">
                Time is paused until you decide. Target: {{ pct(RULES.victoryShare) }} global share.
            </p>
        </div>
    </div>
</template>
