<script setup lang="ts">
import { computed } from 'vue';
import { INITIATIVE_BY_ID } from '../data/initiatives';
import {
    capacityAddition,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    timesCompleted
} from '../engine/initiatives';
import type { InitiativeEffect } from '../engine/types';
import { useGameStore } from '../stores/game';
import { money, num } from '../utils/format';

const props = defineProps<{ defId: InitiativeEffect; countryId?: string }>();
const game = useGameStore();

const def = computed(() => INITIATIVE_BY_ID[props.defId]);
const target = computed(() => (def.value.scope === 'country' ? props.countryId : undefined));
const active = computed(() => game.player?.active.find((a) => a.defId === props.defId && a.countryId === target.value));
const cost = computed(() => (game.player ? initiativeCost(game.player, props.defId, target.value) : 0));
const blocker = computed(() => (game.player ? initiativeBlocker(game.player, props.defId, target.value) : ''));
const months = computed(() => (game.player ? initiativeDuration(game.player, props.defId) : def.value.duration));
const done = computed(() => (game.player ? timesCompleted(game.player, props.defId, target.value) : 0));
const extra = computed(() =>
    props.defId === 'capacity' && game.player ? `+${num(capacityAddition(game.player))} units/mo` : ''
);

function start() {
    game.command({ type: 'startInitiative', defId: props.defId, countryId: target.value });
}
</script>

<template>
    <div class="init" :class="{ busy: !!active }">
        <div class="init-main">
            <div class="init-name">
                {{ def.name }}
                <span v-if="done" class="chip">×{{ done }}</span>
            </div>
            <div class="init-desc">{{ def.desc }} {{ extra }}</div>
            <div v-if="active" class="progress" :aria-label="`${active.monthsLeft} months left`">
                <i :style="{ width: (1 - active.monthsLeft / active.total) * 100 + '%' }"></i>
            </div>
            <div v-if="active" class="init-meta">
                {{ defId === 'advertising' || defId === 'trade_promo' ? 'Running' : 'In progress' }} —
                {{ active.monthsLeft }} mo left
            </div>
            <div v-else class="init-meta">
                {{ money(cost) }} · {{ months }} mo
                <span v-if="blocker" class="why">· {{ blocker }}</span>
            </div>
        </div>
        <button
            v-if="!active"
            class="btn primary"
            :disabled="!!blocker || game.state?.status !== 'playing'"
            @click="start"
        >
            Start
        </button>
    </div>
</template>
