<script setup lang="ts">
import { computed } from 'vue';
import { useGameStore } from '../stores/game';

const game = useGameStore();
const w = computed(() => game.state?.warning ?? null);

function dismiss(open: boolean) {
    const panel = w.value?.panel;
    if (game.command({ type: 'dismissWarning' }) && open && panel) game.panel = panel;
}
</script>

<template>
    <div v-if="w && game.state?.status === 'playing'" class="modal-back">
        <div class="modal narrow warning" role="alertdialog" :aria-label="w.title">
            <p class="eyebrow">⚠ Board warning {{ w.number }}</p>
            <h2>{{ w.title }}</h2>
            <p>{{ w.text }}</p>
            <div class="row">
                <button class="btn primary" @click="dismiss(true)">{{ w.action }}</button>
                <button class="btn" @click="dismiss(false)">Dismiss</button>
            </div>
            <p class="muted small">
                The board warns once about each kind of problem, and never twice about the same thing.
            </p>
        </div>
    </div>
</template>
