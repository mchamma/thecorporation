<script setup lang="ts">
import { computed } from 'vue';
import { INITIATIVE_BY_ID } from '../data/initiatives';
import {
    capacityAddition,
    firmBlocker,
    firmOffer,
    projectCrew,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    timesCompleted,
    firmName
} from '../engine/initiatives';
import { loanOffer } from '../engine/finance';
import type { InitiativeEffect } from '../engine/types';
import { projectEta, teamFor, teamProjects, teamSize } from '../engine/staff';
import { COUNTRY_BY_ID } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money, num, pct } from '../utils/format';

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

/**
 * Who does the work. A market entry is run by the home region's Marketing team: its people set the
 * pace, and the entry takes one of the team's project slots while it runs.
 */
const crew = computed(() => {
    const p = game.player;
    if (!p || props.defId !== 'entry') return null;
    const key = teamFor(p, props.defId, target.value);
    return {
        home: COUNTRY_BY_ID[p.homeId].name,
        size: teamSize(p, key),
        full: projectCrew(p, props.defId, target.value),
        running: teamProjects(p, key).length,
        slots: RULES.staff.maxParallel
    };
});

function start() {
    game.command({ type: 'startInitiative', defId: props.defId, countryId: target.value });
}

/** When cash is the only thing in the way, the loan that would cover it. */
const loan = computed(() => {
    if (blocker.value !== 'Not enough cash' || !game.player || !game.state) return null;
    const offer = loanOffer(game.player, game.state.month, cost.value);
    return offer.refused ? null : offer;
});
function borrowAndStart() {
    if (loan.value && game.command({ type: 'loan', amount: loan.value.amount })) start();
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
            <div v-if="crew && !active" class="init-meta">
                Run by your {{ crew.home }} Marketing team and paid from the Marketing fund: {{ crew.size }}
                {{ crew.size === 1 ? 'person' : 'people' }} there now, {{ crew.full }} for full speed. It is running
                {{ crew.running }} of the {{ crew.slots }} projects it can handle at once.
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
                <span v-if="blocker" class="why">· {{ blocker }}</span>
            </div>
        </div>
        <button
            v-if="!active && loan"
            class="btn primary two-line"
            :disabled="game.state?.status !== 'playing'"
            @click="borrowAndStart"
        >
            Borrow {{ money(loan.amount) }} and start
            <small>{{ pct(loan.rate, 1) }} a year · {{ money(loan.monthly) }}/mo</small>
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
            :disabled="!!blocker || game.state?.status !== 'playing'"
            @click="start"
        >
            Start
        </button>
    </div>
</template>
