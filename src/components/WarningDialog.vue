<script setup lang="ts">
import { computed } from 'vue';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';

const game = useGameStore();
const w = computed(() => game.state?.warning ?? null);
const left = computed(() => RULES.advisor.maxWarnings - (w.value?.number ?? 0));

function dismiss(open: boolean) {
    const panel = w.value?.panel;
    if (game.command({ type: 'dismissWarning' }) && open && panel) game.panel = panel;
}
</script>

<template>
    <div v-if="w && game.state?.status === 'playing'" class="modal-back">
        <div class="modal narrow warning" role="alertdialog" :aria-label="w.title">
            <p class="eyebrow">⚠ Board warning {{ w.number }} of {{ RULES.advisor.maxWarnings }}</p>
            <h2>{{ w.title }}</h2>
            <p>{{ w.text }}</p>
            <div class="row">
                <button class="btn primary" @click="dismiss(true)">{{ w.action }}</button>
                <button class="btn" @click="dismiss(false)">Dismiss</button>
            </div>
            <p class="muted small">
                {{
                    left > 0
                        ? `The board will warn you ${left} more time${left === 1 ? '' : 's'} this game, and never twice about the same thing.`
                        : 'This was the last warning the board will give you this game.'
                }}
            </p>
        </div>
    </div>
</template>
