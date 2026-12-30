<script setup lang="ts">
import { computed } from 'vue';
import { officerOf, ROLES } from '../engine/officers';
import { finalScore } from '../engine/scoring';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money, pct } from '../utils/format';
import OfficerAvatar from './OfficerAvatar.vue';

const game = useGameStore();
const s = computed(() => game.state!);
const pending = computed(() => s.value.pending);
/** The officer a decision is about, for their portrait. */
const officer = computed(() => (pending.value?.dept ? officerOf(game.player!, pending.value.dept) : undefined));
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
                    <label>Share price</label><b>${{ o.price.toFixed(2) }}</b>
                </div>
                <div class="stat">
                    <label>Global share</label><b>{{ pct(o.share, 1) }}</b>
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
                <button class="btn" @click="game.panel = 'report'">View dashboard</button>
            </div>
        </div>

        <div v-else-if="pending" class="modal narrow" role="alertdialog" :aria-label="pending.title">
            <div v-if="officer" class="event-person">
                <OfficerAvatar :name="officer.name" :region="game.player!.homeId" />
                <div>
                    <b>{{ officer.name }}</b>
                    <div class="muted small">{{ ROLES[pending.dept!].name }}</div>
                </div>
            </div>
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
            <p v-if="pending.id !== 'verdict'" class="muted small">
                Time is paused until you decide. Target: a ${{ RULES.stock.target }} share price.
            </p>
        </div>
    </div>
</template>
