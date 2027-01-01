<script setup lang="ts">
import { computed } from 'vue';
import { INITIATIVE_BY_ID } from '../data/initiatives';
import {
    capacityAddition,
    firmBlocker,
    firmOffer,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    timesCompleted,
    firmName
} from '../engine/initiatives';
import type { InitiativeEffect } from '../engine/types';
import { projectEta } from '../engine/staff';
import { useGameStore } from '../stores/game';
import { money, num } from '../utils/format';

const props = defineProps<{ defId: InitiativeEffect; countryId?: string }>();
const game = useGameStore();

const def = computed(() => INITIATIVE_BY_ID[props.defId]);
const target = computed(() => (def.value.scope === 'country' ? props.countryId : undefined));
const active = computed(() => game.player?.active.find((a) => a.defId === props.defId && a.countryId === target.value));
const firm = computed(() => (game.player && active.value ? firmName(game.player, active.value) : 'a firm'));
const cost = computed(() => (game.player ? initiativeCost(game.player, props.defId, target.value) : 0));
const blocker = computed(() => (game.player ? initiativeBlocker(game.player, props.defId, target.value) : ''));
const months = computed(() =>
    game.player ? initiativeDuration(game.player, props.defId, target.value) : def.value.duration
);
const left = computed(() => (game.player && active.value ? projectEta(game.player, active.value) : 0));
/** A project with nobody on its team does not move. */
const timeLeft = computed(() =>
    Number.isFinite(left.value) ? `${left.value} mo left` : 'stalled: nobody on the team'
);
const pace = computed(() =>
    Number.isFinite(months.value) ? `${months.value} mo` : 'will not move until its team has people'
);
const done = computed(() => (game.player ? timesCompleted(game.player, props.defId, target.value) : 0));
const extra = computed(() =>
    props.defId === 'capacity' && game.player ? `+${num(capacityAddition(game.player))} units/mo` : ''
);

/** A running action can be handed to a consulting firm once. */
const offer = computed(() => (game.player && active.value ? firmOffer(game.player, active.value) : null));
const firmWhy = computed(() => (game.player && active.value ? firmBlocker(game.player, active.value) : null));
function rush() {
    if (active.value) game.command({ type: 'hireFirm', uid: active.value.uid });
}

function start() {
    // A new market is a project for several teams: Start opens its checklist, which decides whether it can go.
    if (props.defId === 'entry' && target.value) {
        game.entryRegion = target.value;
        game.panel = 'projects';
        return;
    }
    game.command({ type: 'startInitiative', defId: props.defId, countryId: target.value });
}

/** Money is the only thing in the way: Finance is where that is settled. */
const short = computed(() => /^(Over budget|Not enough cash)/.test(blocker.value ?? ''));
function meetFinance() {
    game.meetFinance({
        text: `${def.value.name} (${money(cost.value)}). ${blocker.value}.`,
        fund: (blocker.value ?? '').startsWith('Over budget'),
        back: { panel: null, label: 'the map' }
    });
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
            <div v-if="defId === 'entry' && !active" class="init-meta">
                A project for several teams: Start opens its checklist.
            </div>
            <div v-if="active" class="progress" :aria-label="timeLeft">
                <i :style="{ width: (1 - active.work / active.total) * 100 + '%' }"></i>
            </div>
            <div v-if="active" class="init-meta">
                In progress — {{ timeLeft }}
                <template v-if="active.firm"> · 🏢 {{ firm }} is on this</template>
                <span v-else-if="offer && firmWhy" class="why">· {{ firmWhy }}</span>
            </div>
            <div v-else class="init-meta">
                {{ money(cost) }} · {{ pace }}
                <span v-if="blocker && defId !== 'entry'" class="why">· {{ blocker }}</span>
            </div>
        </div>
        <button
            v-if="!active && short && defId !== 'entry'"
            class="btn primary"
            :disabled="game.state?.status !== 'playing'"
            @click="meetFinance"
        >
            Meet with Finance
        </button>
        <button
            v-else-if="active && offer"
            class="btn two-line"
            :disabled="!!firmWhy || game.state?.status !== 'playing'"
            @click="rush"
        >
            Bring in {{ firm }}
            <small>{{ offer.from }} → {{ offer.to }} mo · {{ money(offer.fee) }}</small>
        </button>
        <button
            v-else-if="!active"
            class="btn primary"
            :disabled="(!!blocker && defId !== 'entry') || game.state?.status !== 'playing'"
            @click="start"
        >
            Start
        </button>
    </div>
</template>
