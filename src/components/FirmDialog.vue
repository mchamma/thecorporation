<script setup lang="ts">
import { computed, watch } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { FUNDS, INITIATIVE_BY_ID } from '../data/initiatives';
import { seatOf } from '../engine/officers';
import { firmBlocker, firmName, firmOffer, timesCompleted } from '../engine/initiatives';
import { projectEta } from '../engine/staff';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money } from '../utils/format';

/** One running action, and the consulting firm that can be brought in to finish it sooner. */
const game = useGameStore();
const p = computed(() => game.player!);
const a = computed(() => p.value.active.find((x) => x.uid === game.firmUid));
// The action finished or was the last thing open: nothing left to show.
watch(a, (now) => !now && close(), { immediate: true });

const def = computed(() => (a.value ? INITIATIVE_BY_ID[a.value.defId] : null));
const name = computed(() => {
    if (!a.value || !def.value) return '';
    const held = timesCompleted(p.value, a.value.defId, a.value.countryId);
    const base =
        a.value.defId === 'nextgen'
            ? `Generation ${held + 2}`
            : def.value.levels
              ? `${def.value.name} ${held + 1}`
              : def.value.name;
    return a.value.countryId ? `${base} · ${COUNTRY_BY_ID[a.value.countryId].name}` : base;
});
const firm = computed(() => (a.value ? firmName(p.value, a.value) : ''));
const left = computed(() => (a.value ? projectEta(p.value, a.value) : 0));
const offer = computed(() => (a.value ? firmOffer(p.value, a.value) : null));
const blocker = computed(() => (a.value ? firmBlocker(p.value, a.value) : null));
const fund = computed(() =>
    def.value ? FUNDS.find((f) => f.id === seatOf(def.value!.dept, def.value!.id))!.name : ''
);
const R = RULES.recall;

function hire() {
    if (a.value && game.command({ type: 'hireFirm', uid: a.value.uid })) close();
}
function close() {
    game.firmUid = null;
}
</script>

<template>
    <div v-if="a && def" class="modal-back" @click.self="close">
        <div class="modal" role="dialog" aria-label="Bring in a consulting firm">
            <header>
                <h2>🏢 {{ name }}</h2>
                <button class="btn icon" aria-label="Close" @click="close">✕</button>
            </header>
            <div class="progress"><i :style="{ width: (1 - a.work / a.total) * 100 + '%' }"></i></div>
            <p class="muted small">
                {{ Math.round((1 - a.work / a.total) * 100) }}% done ·
                {{ Number.isFinite(left) ? `${left} mo left` : 'stalled: nobody on the team' }}
            </p>
            <template v-if="a.firm">
                <p>{{ firm }} is already on this. An action can be rushed once.</p>
            </template>
            <template v-else-if="offer">
                <p>
                    <b>{{ firm }}</b> can finish this in <b>{{ offer.to }} mo</b> instead of {{ offer.from }}, for a
                    one-off fee of <b>{{ money(offer.fee) }}</b> from the {{ fund }} fund. The closer an action is to
                    done, the less they charge.
                </p>
                <p v-if="a.pitch">
                    🏷 They have time to spare and are offering <b>{{ Math.round(a.pitch.discount * 100) }}% off</b>,
                    already in the fee above, for {{ a.pitch.left }} more {{ a.pitch.left === 1 ? 'month' : 'months' }}.
                </p>
                <p v-if="a.defId === 'nextgen'" class="warn">
                    A rushed launch makes a recall {{ R.rushedMult }} times likelier for its first
                    {{ R.launchMonths }} months.
                </p>
                <p v-if="blocker" class="warn">{{ blocker }}</p>
            </template>
            <p v-else>{{ blocker }}</p>
            <div class="row">
                <button
                    v-if="offer"
                    class="btn primary big two-line"
                    :disabled="!!blocker || game.state?.status !== 'playing'"
                    @click="hire"
                >
                    Bring in {{ firm }}
                    <small>{{ offer.from }} → {{ offer.to }} mo · {{ money(offer.fee) }}</small>
                </button>
                <button class="btn big" @click="close">{{ offer ? 'Not now' : 'Close' }}</button>
            </div>
        </div>
    </div>
</template>
