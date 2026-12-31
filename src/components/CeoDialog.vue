<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRIES } from '../data/countries';
import { MOODS, moodIndex } from '../engine/board';
import { actBlocker, actionEffect, LESSONS, lessonStatus, studyBlocker } from '../engine/ceo';
import { ROLES } from '../engine/officers';
import { expectedPrice } from '../engine/stock';
import type { Seat } from '../engine/types';
import { useGameStore } from '../stores/game';
import { dateLabel, money, pct } from '../utils/format';
import OfficerAvatar from './OfficerAvatar.vue';

/** The player as a person: who they are, how long they have had the job, how the board sees them, and who reports to them. */
const game = useGameStore();
const p = computed(() => game.player!);
const o = computed(() => game.objectives!);

const name = computed(() => p.value.ceo?.trim() || 'The CEO');
const tenure = computed(() => {
    const m = game.state!.month;
    const years = Math.floor(m / 12);
    const months = m % 12;
    const parts = [];
    if (years) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
    if (months || !years) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
    return `Since ${dateLabel(0)} · ${parts.join(' ')}`;
});
const mood = computed(() => MOODS[moodIndex(game.state!.board.sentiment)]);
const record = computed(() => {
    const want = expectedPrice(game.state!);
    const ratio = o.value.price / want;
    return [
        {
            label: 'Board',
            value: `${mood.value.face} ${mood.value.name}`,
            tone: game.state!.board.sentiment < 35 ? 'bad' : ''
        },
        {
            label: 'Share price',
            value: `$${o.value.price.toFixed(2)}`,
            sub:
                ratio >= 1
                    ? `${Math.round((ratio - 1) * 100)}% ahead of expected`
                    : `${Math.round((1 - ratio) * 100)}% behind expected`,
            tone: ratio >= 1 ? 'good' : ratio >= 0.5 ? 'warn' : 'bad'
        },
        {
            label: 'Global share',
            value: pct(o.value.share, 1),
            sub: `${o.value.markets} of ${COUNTRIES.length} regions`
        },
        {
            label: 'Milestones',
            value: `${o.value.milestones}`,
            sub: o.value.listed ? `next at $${o.value.goal}` : 'not listed yet'
        },
        {
            label: 'Profit streak',
            value: `${o.value.streak} mo`,
            sub: o.value.streak ? 'months in profit' : 'not in profit'
        }
    ];
});
/** Each lesson as a card: what it opens, and the one thing to do about it now. */
interface LessonCard {
    id: string;
    icon: string;
    name: string;
    opens: string;
    effect: string;
    state: 'new' | 'studying' | 'ready' | 'resting';
    done?: number;
    note?: string;
    button?: string;
    why?: string | null;
    run?: () => void;
}
const lessons = computed<LessonCard[]>(() =>
    LESSONS.map((l): LessonCard => {
        const s = lessonStatus(game.state!, p.value, l.id);
        const a = l.action;
        const base = { id: l.id, icon: l.icon, name: l.name, opens: a.name, effect: actionEffect(l) };
        if (s.studying)
            return { ...base, state: 'studying', done: 1 - s.studying / l.months, note: `${s.studying} mo left` };
        if (!s.learned)
            return {
                ...base,
                state: 'new',
                button: `Study · ${money(l.cost)} · ${l.months} mo`,
                why: studyBlocker(game.state!, p.value, l.id),
                run: () => game.command({ type: 'ceoStudy', lesson: l.id })
            };
        if (s.wait)
            return { ...base, state: 'resting', done: 1 - s.wait / a.cooldownMonths, note: `Again in ${s.wait} mo` };
        return {
            ...base,
            state: 'ready',
            button: a.cost ? `${a.name} · ${money(a.cost)}` : a.name,
            why: actBlocker(game.state!, p.value, l.id),
            run: () => game.command({ type: 'ceoAct', lesson: l.id })
        };
    })
);
const reports = computed(() =>
    (Object.keys(ROLES) as Seat[]).map((seat) => {
        const who = p.value.officers[seat];
        return { seat, title: ROLES[seat].title, role: ROLES[seat].name, name: who?.name ?? '' };
    })
);
</script>

<template>
    <div class="modal-back" @click.self="game.panel = null">
        <div class="modal ceo-dialog" role="dialog" aria-label="CEO profile">
            <header>
                <h2>CEO profile</h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>
            <div class="ceo-head">
                <OfficerAvatar :name="name" :region="p.homeId" />
                <div>
                    <b>{{ name }}</b>
                    <div>Chief Executive Officer · {{ p.name }}</div>
                    <div class="muted small">{{ tenure }}</div>
                </div>
            </div>
            <ul class="ceo-record">
                <li v-for="r in record" :key="r.label">
                    <label>{{ r.label }}</label>
                    <b :class="r.tone ? 'tone-' + r.tone : ''">{{ r.value }}</b>
                    <span class="muted small">{{ r.sub }}</span>
                </li>
            </ul>
            <h3>Lessons</h3>
            <ul class="ceo-lessons">
                <li v-for="l in lessons" :key="l.id" :class="l.state">
                    <span class="icon">{{ l.icon }}</span>
                    <div class="what">
                        <b>{{ l.name }}</b>
                        <div class="small">{{ l.opens }}: {{ l.effect }}</div>
                    </div>
                    <div class="do">
                        <button
                            v-if="l.run"
                            class="btn"
                            :class="{ primary: l.state === 'ready' }"
                            :disabled="!!l.why"
                            @click="l.run()"
                        >
                            {{ l.button }}
                        </button>
                        <template v-else>
                            <span class="progress"><i :style="{ width: (l.done ?? 0) * 100 + '%' }"></i></span>
                            <span class="muted small"
                                >{{ l.state === 'studying' ? 'Studying · ' : '' }}{{ l.note }}</span
                            >
                        </template>
                        <span v-if="l.run && l.why" class="muted small">{{ l.why }}</span>
                    </div>
                </li>
            </ul>
            <h3>Reports to you</h3>
            <ul class="ceo-reports">
                <li v-for="r in reports" :key="r.seat" :class="{ vacant: !r.name }">
                    <OfficerAvatar v-if="r.name" :name="r.name" :region="p.homeId" />
                    <span v-else class="seat">{{ r.title }}</span>
                    <div>
                        <b>{{ r.name || 'Vacant' }}</b>
                        <div class="muted small">{{ r.role }}</div>
                    </div>
                </li>
            </ul>
        </div>
    </div>
</template>
