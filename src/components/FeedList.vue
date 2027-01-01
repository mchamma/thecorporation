<script setup lang="ts">
import { NEWS_CATS } from '../engine/news';
import type { GameEvent, NewsCat } from '../engine/types';
import { useGameStore } from '../stores/game';
import { dateLabel } from '../utils/format';

/** A list of memos or news, newest first, each with the button its writer attached. */
defineProps<{ items: (GameEvent & { cat: NewsCat })[]; empty?: string }>();
const game = useGameStore();
const catOf = (cat: NewsCat) => NEWS_CATS.find((c) => c.id === cat)!;
</script>

<template>
    <p v-if="!items.length" class="muted small">{{ empty ?? 'Nothing of this kind yet.' }}</p>
    <div v-for="(e, i) in items" :key="i" class="news static" :class="e.kind">
        <small class="cat">{{ catOf(e.cat).icon }} {{ catOf(e.cat).name }} · {{ dateLabel(e.month) }}</small>
        <b>{{ e.title }}</b>
        <span>{{ e.text }}</span>
        <small v-if="e.from" class="from">— {{ e.from }}</small>
        <button v-if="e.go" class="btn memo-go" @click="game.follow(e.go)">{{ e.go.label }} ›</button>
    </div>
</template>
