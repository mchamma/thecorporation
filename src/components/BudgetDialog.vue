<script setup lang="ts">
import { computed, reactive } from 'vue';
import { DEPTS } from '../data/initiatives';
import { DEPT_IDS, totalShare } from '../engine/budget';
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
    growth: 'Advertising, word of mouth and sales channels, market entries and local promotions. Also pays advertising upkeep every month.',
    product: 'Engineering, performance, ecosystem and new phone generations, plus localization and service centres.',
    operations:
        'Cost engineering, hubs, automation, supply resilience, capacity, local distribution centres and plants.',
    governance: 'Compliance, legal and audit, plus local incentive deals and customer financing.'
};
const marketingNote = computed(() => {
    const cost = marketingCost(p.value);
    if (!cost) return 'Advertising levels add a monthly running cost that this budget must cover.';
    const share = hasHistory.value ? ` (${Math.ceil((cost / gross.value) * 100)}% of gross margin)` : '';
    return `Advertising upkeep is currently ${money(cost)}/mo${share}.`;
});

function amount(dept: Dept): string {
    if (first.value) return `starts with ${money((RULES.budgetSeed * draft[dept]) / 100)}`;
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
    if (game.command({ type: 'setBudgets', shares })) game.panel = null;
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
            <p class="muted small">
                Give each department a share of gross margin (revenue minus cost of goods). Every month that share is
                added to the department's fund, and the department can only spend what is in its fund. Unspent funds
                carry over, and you can change the shares at any time.
                <template v-if="first">
                    Nothing has been sold yet, so each department starts with a fund sized by its share.
                </template>
            </p>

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
                <div class="muted small">{{ HINTS[d.id] }}</div>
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

            <div class="row">
                <button class="btn primary big" @click="confirm">
                    {{ first ? 'Approve budgets' : 'Apply changes' }}
                </button>
            </div>
        </div>
    </div>
</template>
