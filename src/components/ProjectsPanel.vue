<script setup lang="ts">
import { computed } from 'vue';
import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { TRACKS } from '../data/initiatives';
import { budgetLeft } from '../engine/budget';
import { initiativeBlocker, initiativeCost, initiativeDuration } from '../engine/initiatives';
import { emptySeats, ROLES } from '../engine/officers';
import { entryDraw, freePeople, projectEta, teamKey } from '../engine/staff';
import { entryCompliance, entryComplianceNeed, lvl, lvlIn, scrutinyBand } from '../engine/tracks';
import type { Dept, TrackId } from '../engine/types';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { dateLabel, money } from '../utils/format';

/**
 * The one project that belongs to no single department: entering a new market. It opens from the
 * region's Start button as a checklist with a line for each team that has a part in it, and the
 * entry is started from here once every line is in place.
 */
const game = useGameStore();
const p = computed(() => game.player!);
const home = computed(() => COUNTRY_BY_ID[p.value.homeId]);
const playing = computed(() => game.state!.status === 'playing');

interface Step {
    team: string;
    text: string;
    /** done: in place. todo: still needed before it can start. warn: it can start, but will be slow or thin. */
    state: 'done' | 'todo' | 'warn';
    note?: string;
    /** Where to go to deal with it. */
    go?: () => void;
    /** A switch in place of a tick: shipping from the home region. */
    toggle?: { on: boolean; set: (on: boolean) => void };
}
const open = (dept: Dept, region: string, tile = '') => game.openDept(dept, region, tile);
const hasAny = (region: string, group: string) =>
    TRACKS.some((t) => t.dept === 'growth' && t.group === group && lvlIn(p.value, t.id as TrackId, region) > 0);

function shipping(region: string): Step {
    const pos = p.value.markets[region];
    return {
        team: 'Freight',
        text: `Ship from ${home.value.name} when stock runs short`,
        state: pos.transfer || pos.factories > 0 ? 'done' : 'warn',
        note: `$${RULES.supply.shippingCostPerUnit} a phone`,
        toggle: { on: pos.transfer, set: (on) => game.command({ type: 'setTransfer', countryId: region, on }) }
    };
}

/** Every region but home: what stands between the company and selling there, team by team. */
const markets = computed(() =>
    COUNTRIES.filter((c) => c.id === game.entryRegion && c.id !== p.value.homeId).map((c) => {
        const pos = p.value.markets[c.id];
        const running = p.value.active.find((a) => a.defId === 'entry' && a.countryId === c.id);
        const steps: Step[] = [];
        if (pos.present) {
            steps.push({
                team: 'Marketing',
                text: 'Sales offices open',
                state: 'done',
                note: pos.enteredMonth !== undefined ? dateLabel(pos.enteredMonth) : ''
            });
            steps.push(shipping(c.id));
            const building = p.value.active.some((a) => a.defId === 'factory' && a.countryId === c.id);
            steps.push({
                team: 'Operations',
                text: 'A factory in the region',
                state: pos.factories > 0 ? 'done' : 'warn',
                note:
                    pos.factories > 0
                        ? `${pos.factories} built`
                        : building
                          ? 'being built'
                          : 'optional: makes phones here',
                go: () => open('operations', c.id, 'plant')
            });
            steps.push({
                team: 'Marketing',
                text: 'Advertising started',
                state: hasAny(c.id, 'Awareness') ? 'done' : 'todo',
                go: () => open('growth', c.id)
            });
            steps.push({
                team: 'Marketing',
                text: 'Sales channels signed',
                state: hasAny(c.id, 'Reach') ? 'done' : 'todo',
                go: () => open('growth', c.id)
            });
        } else {
            const missing = emptySeats(p.value);
            steps.push({
                team: 'Leadership',
                text: 'All five chief officers hired',
                state: missing.length ? 'todo' : 'done',
                note: missing.length ? `no ${missing.map((s) => ROLES[s].title).join(', ')}` : ''
            });
            const erp = lvl(p.value, 'audit') >= 1;
            steps.push({
                team: 'Finance',
                text: 'ERP system in place',
                state: erp ? 'done' : 'todo',
                note: erp ? '' : 'Audit level 1',
                go: () => {
                    game.focus = 'audit';
                    game.panel = 'finance';
                }
            });
            const need = entryComplianceNeed(p.value, c.id);
            const have = entryCompliance(p.value);
            steps.push({
                team: 'Legal',
                text: `Compliance level ${need} in ${home.value.name}`,
                state: have >= need ? 'done' : 'todo',
                note: have >= need ? '' : `at level ${have}`,
                go: () => open('governance', p.value.homeId, 'compliance')
            });
            const frozen = scrutinyBand(p.value, 'regulators') >= 2;
            steps.push({
                team: 'Legal',
                text: 'Regulators calm enough to allow it',
                state: frozen ? 'todo' : 'done',
                note: frozen ? 'entries are frozen' : '',
                go: () => open('governance', p.value.homeId)
            });
            const cost = initiativeCost(p.value, 'entry', c.id);
            const fund = budgetLeft(p.value, 'growth');
            steps.push({
                team: 'Finance',
                text: `${money(cost)} in the Marketing fund`,
                state: running || fund >= cost ? 'done' : 'todo',
                note: running ? 'paid' : `fund holds ${money(fund)}`,
                go: () => {
                    game.budgetBack = 'projects';
                    game.panel = 'budget';
                }
            });
            // Marketing, Operations and Legal each lend people for as long as the market takes to open.
            for (const dept of ['growth', 'operations', 'governance'] as const) {
                const k = teamKey(dept, p.value.homeId);
                const lend = entryDraw(p.value, k);
                const spare = freePeople(p.value, k);
                const name = { growth: 'Marketing', operations: 'Operations', governance: 'Legal' }[dept];
                steps.push({
                    team: name,
                    text: `${lend} people on loan from the ${home.value.name} team`,
                    state: running || spare >= lend ? 'done' : 'todo',
                    note: running ? 'back when it opens' : spare >= lend ? 'back when it opens' : `${spare} free`,
                    go: () => open(dept, p.value.homeId, 'team')
                });
            }
            steps.push(shipping(c.id));
        }
        const eta = running ? projectEta(p.value, running) : 0;
        const months = initiativeDuration(p.value, 'entry', c.id);
        return {
            id: c.id,
            name: c.name,
            state: pos.present ? 'open' : running ? 'entering' : 'closed',
            steps,
            done: steps.filter((s) => s.state === 'done').length,
            progress: running ? 1 - running.work / running.total : 0,
            eta: Number.isFinite(eta) ? `${eta} mo left` : 'stalled: nobody on the team',
            button: `Enter ${c.name} · ${money(initiativeCost(p.value, 'entry', c.id))}${Number.isFinite(months) ? ` · ${months} mo` : ''}`,
            why: pos.present || running ? null : initiativeBlocker(p.value, 'entry', c.id),
            start: () => game.command({ type: 'startInitiative', defId: 'entry', countryId: c.id }),
            // Money is what stands in the way: Finance is where that is settled.
            meet: (why: string) =>
                game.meetFinance({
                    text: `Entering ${c.name} (${money(initiativeCost(p.value, 'entry', c.id))}). ${why}.`,
                    fund: why.startsWith('Over budget'),
                    back: { panel: 'projects', region: c.id, label: 'the checklist' }
                })
        };
    })
);
const MONEY = /^(Over budget|Not enough cash)/;
const MARK = { done: '✓', todo: '○', warn: '!' };
</script>

<template>
    <div class="modal-back" @click.self="game.panel = null">
        <div class="modal projects-panel" role="dialog" aria-label="New market project">
            <header>
                <h2>
                    📋 New market<template v-if="markets[0]">: {{ markets[0].name }}</template>
                </h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>

            <div class="pp-markets">
                <section v-for="m in markets" :key="m.id" class="pp-market" :class="m.state">
                    <header>
                        <b>{{ m.name }}</b>
                        <span class="chip">
                            {{
                                m.state === 'open'
                                    ? 'Selling here'
                                    : m.state === 'entering'
                                      ? 'Entering'
                                      : 'Not entered'
                            }}
                            · {{ m.done }}/{{ m.steps.length }}
                        </span>
                    </header>
                    <ul>
                        <li v-for="s in m.steps" :key="s.team + s.text" :class="s.state">
                            <label v-if="s.toggle" class="pp-step">
                                <input
                                    class="switch"
                                    role="switch"
                                    type="checkbox"
                                    :checked="s.toggle.on"
                                    :disabled="!playing"
                                    @change="s.toggle.set(($event.target as HTMLInputElement).checked)"
                                />
                                <span class="text">
                                    {{ s.text }}
                                    <span class="muted small"
                                        >{{ s.team }}<template v-if="s.note"> · {{ s.note }}</template></span
                                    >
                                </span>
                            </label>
                            <button v-else class="pp-step" :disabled="!s.go" @click="s.go?.()">
                                <span class="mark">{{ MARK[s.state] }}</span>
                                <span class="text">
                                    {{ s.text }}
                                    <span class="muted small"
                                        >{{ s.team }}<template v-if="s.note"> · {{ s.note }}</template></span
                                    >
                                </span>
                                <span v-if="s.go && s.state !== 'done'" class="go">›</span>
                            </button>
                        </li>
                    </ul>
                    <template v-if="m.state === 'entering'">
                        <div class="progress"><i :style="{ width: m.progress * 100 + '%' }"></i></div>
                        <span class="muted small">{{ m.eta }}</span>
                    </template>
                    <template v-else-if="m.state === 'closed'">
                        <button
                            v-if="m.why && MONEY.test(m.why)"
                            class="btn primary"
                            :disabled="!playing"
                            @click="m.meet(m.why)"
                        >
                            Meet with Finance
                        </button>
                        <button v-else class="btn primary" :disabled="!!m.why || !playing" @click="m.start()">
                            {{ m.button }}
                        </button>
                        <span v-if="m.why" class="muted small">{{ m.why }}</span>
                    </template>
                </section>
            </div>
        </div>
    </div>
</template>
