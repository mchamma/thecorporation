<script setup lang="ts">
import { computed, reactive } from 'vue';
import { DEPTS } from '../data/initiatives';
import { DEPT_IDS, moveFundsBlocker, totalShare } from '../engine/budget';
import { payroll } from '../engine/staff';
import { marketingCost } from '../engine/market';
import type { Dept, DeptBudgets } from '../engine/types';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { money } from '../utils/format';

const game = useGameStore();
const p = computed(() => game.player!);
const s = computed(() => game.state!);
/** True on day one, when the budgets are set for the first time. */
const first = computed(() => s.value.budgetDue);

/** Whole percentages of gross margin, per department. */
const draft = reactive<DeptBudgets>(
    Object.fromEntries(DEPT_IDS.map((d) => [d, Math.round(p.value.budgetShare[d] * 100)])) as DeptBudgets
);

/** Day one only: dollars of the starting cash handed to each department. */
const start = reactive<DeptBudgets>({ ...RULES.startFunds });
const startTotal = computed(() => DEPT_IDS.reduce((sum, d) => sum + start[d], 0));
const reserve = computed(() => p.value.cash - startTotal.value);

/** What a department pays out every month whatever you decide: salaries, wages and advertising upkeep. */
function runRate(dept: Dept): number {
    return payroll(p.value, dept) + (dept === 'growth' ? marketingCost(p.value) : 0);
}
/** How long a fund lasts at that rate, with nothing coming in and no projects bought. */
function runway(dept: Dept, fund: number): string {
    const rate = runRate(dept);
    if (!rate) return 'no monthly costs yet';
    const months = Math.floor(Math.max(0, fund) / rate);
    return `${money(rate)}/mo in salaries and upkeep · covers ${months > 99 ? '99+' : months} months`;
}

const STEP = RULES.fundStep;
function canMove(dept: Dept, amount: number): boolean {
    return !moveFundsBlocker(p.value, dept, amount);
}
function move(dept: Dept, amount: number) {
    game.command({ type: 'moveFunds', dept, amount });
}

function setStart(dept: Dept, e: Event) {
    const input = e.target as HTMLInputElement;
    const room = p.value.cash - (startTotal.value - start[dept]);
    start[dept] = Math.max(0, Math.min(Number(input.value), Math.floor(room / STEP) * STEP));
    input.value = String(start[dept]);
}

const gross = computed(() => Math.max(0, p.value.last.revenue - p.value.last.cogs));
const hasHistory = computed(() => gross.value > 0);
const total = computed(() => totalShare(draft));
/** Share of gross margin that running costs and interest took last month (they are not budgeted). */
const fixedShare = computed(() => {
    const f = p.value.last;
    return hasHistory.value ? ((f.cashOpex - f.marketingCost + f.interest) / gross.value) * 100 : 0;
});
const profitShare = computed(() => 100 - total.value - fixedShare.value);

const HINTS: Record<Dept, string> = {
    growth: 'Advertising, word of mouth and sales channels, and market entries. Also pays advertising upkeep every month.',
    product: 'Engineering, performance, ecosystem and new phone generations.',
    operations: 'Cost engineering, hubs, automation, supply resilience and capacity.',
    governance: 'Compliance, legal and audit.'
};
const marketingNote = computed(() => {
    const cost = marketingCost(p.value);
    if (!cost) return 'Advertising levels add a monthly running cost that this budget must cover.';
    const share = hasHistory.value ? ` (${Math.ceil((cost / gross.value) * 100)}% of gross margin)` : '';
    return `Advertising upkeep is currently ${money(cost)}/mo${share}.`;
});

function amount(dept: Dept): string {
    const monthly = hasHistory.value ? ` · about ${money((gross.value * draft[dept]) / 100)}/mo` : '';
    return `${money(p.value.funds[dept])} available${monthly}`;
}

function setValue(dept: Dept, e: Event) {
    const input = e.target as HTMLInputElement;
    const room = 100 - (total.value - draft[dept]);
    draft[dept] = Math.max(0, Math.min(Number(input.value), room));
    input.value = String(draft[dept]);
}

function confirm() {
    const shares = Object.fromEntries(DEPT_IDS.map((d) => [d, draft[d] / 100])) as DeptBudgets;
    const sent = first.value
        ? { type: 'setBudgets' as const, shares, start: { ...start } }
        : { type: 'setBudgets' as const, shares };
    if (game.command(sent)) game.panel = null;
}

function cancel() {
    game.panel = null;
}
</script>

<template>
    <div class="modal-back">
        <div class="modal" role="dialog" aria-label="Department budgets">
            <header>
                <h2>🗂 Department budgets</h2>
                <button v-if="!first" class="btn icon" aria-label="Close" @click="cancel">✕</button>
            </header>
            <template v-if="first">
                <p class="muted small">
                    You have {{ money(p.cash) }} and nothing sold yet. Decide how much of it each department may spend.
                    Hiring, salaries and projects come out of a department's fund; what you keep in reserve pays for
                    production and running costs.
                </p>
                <div v-for="d in DEPTS" :key="d.id" class="budget-row">
                    <div class="budget-head">
                        <span
                            ><b>{{ d.icon }} {{ d.name }}</b></span
                        >
                        <b class="amount">{{ money(start[d.id]) }}</b>
                    </div>
                    <input
                        type="range"
                        min="0"
                        :max="p.cash"
                        :step="STEP"
                        :value="start[d.id]"
                        :aria-label="`${d.name} starting fund`"
                        @input="setStart(d.id, $event)"
                    />
                    <div class="muted small">{{ HINTS[d.id] }}</div>
                </div>
                <div class="card">
                    <table class="sums">
                        <tbody>
                            <tr>
                                <td>To department funds</td>
                                <td class="r">{{ money(startTotal) }}</td>
                            </tr>
                            <tr class="total">
                                <td>Kept in reserve</td>
                                <td class="r">{{ money(reserve) }}</td>
                            </tr>
                        </tbody>
                    </table>
                    <p class="muted small">
                        Nobody works here yet: hire your first teams from each department's screen. Once you are
                        selling, each department also receives a share of gross margin every month ({{
                            DEPTS.map((d) => `${d.name} ${draft[d.id]}%`).join(', ')
                        }}). You can change those shares, and move reserve cash into a fund, from Budget at any time.
                    </p>
                </div>
            </template>
            <template v-else>
                <p class="muted small">
                    A department can only spend what is in its fund. Each month it receives its share of gross margin
                    (revenue minus cost of goods), and unspent money carries over. You can also raise or lower a fund
                    yourself whenever you have the cash. A fund is an allowance: no money moves until it is spent.
                </p>
                <div class="card fund-free">
                    <span>Cash in the bank</span><b>{{ money(p.cash) }}</b>
                </div>
                <div v-for="d in DEPTS" :key="d.id" class="budget-row">
                    <div class="budget-head">
                        <span
                            ><b>{{ d.icon }} {{ d.name }}</b> <span class="muted small">{{ amount(d.id) }}</span></span
                        >
                        <b class="amount">{{ draft[d.id] }}%</b>
                    </div>
                    <input
                        type="range"
                        min="0"
                        :max="RULES.maxBudgetShare * 100"
                        step="1"
                        :value="draft[d.id]"
                        :aria-label="`${d.name} share of gross margin`"
                        @input="setValue(d.id, $event)"
                    />
                    <div class="muted small">{{ runway(d.id, p.funds[d.id]) }}</div>
                    <div class="fund-move">
                        <button class="btn" :disabled="!canMove(d.id, -STEP)" @click="move(d.id, -STEP)">
                            − {{ money(STEP) }}
                        </button>
                        <button class="btn" :disabled="!canMove(d.id, STEP)" @click="move(d.id, STEP)">
                            + {{ money(STEP) }}
                        </button>
                    </div>
                    <div v-if="d.id === 'growth'" class="muted small">{{ marketingNote }}</div>
                </div>

                <div class="card">
                    <table class="sums">
                        <tbody>
                            <tr v-if="hasHistory">
                                <td>Gross margin last month</td>
                                <td class="r">{{ money(gross) }}</td>
                            </tr>
                            <tr>
                                <td>To department funds</td>
                                <td class="r">
                                    {{ total }}%<template v-if="hasHistory">
                                        · {{ money((gross * total) / 100) }}/mo</template
                                    >
                                </td>
                            </tr>
                            <tr v-if="hasHistory">
                                <td>Running costs and interest (not budgeted)</td>
                                <td class="r">{{ Math.round(fixedShare) }}%</td>
                            </tr>
                            <tr class="total">
                                <td>
                                    {{
                                        hasHistory
                                            ? 'Left as profit if every fund is spent'
                                            : 'Left for running costs and profit'
                                    }}
                                </td>
                                <td class="r" :class="{ neg: hasHistory && profitShare < 0 }">
                                    {{ Math.round(hasHistory ? profitShare : 100 - total) }}%
                                </td>
                            </tr>
                        </tbody>
                    </table>
                    <p v-if="hasHistory && profitShare < 0" class="warn">
                        ⚠ If departments spend everything they receive, the company loses money each month.
                    </p>
                </div>
            </template>

            <div class="row">
                <button class="btn primary big" @click="confirm">
                    {{ first ? 'Approve budgets' : 'Apply share changes' }}
                </button>
            </div>
        </div>
    </div>
</template>
