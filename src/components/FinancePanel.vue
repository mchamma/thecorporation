<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { DEPTS } from '../data/initiatives';
import { DEPT_IDS } from '../engine/budget';
import { useGameStore } from '../stores/game';
import { dateLabel, money } from '../utils/format';

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

const game = useGameStore();
const moneyEl = ref<HTMLDivElement | null>(null);
const shareEl = ref<HTMLDivElement | null>(null);
let moneyChart: echarts.ECharts | null = null;
let shareChart: echarts.ECharts | null = null;
let observer: ResizeObserver | null = null;

const p = computed(() => game.player!);
const f = computed(() => p.value.last);
const INK = '#9c9c9c';
const GRID = '#303030';
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

function base(unit: (v: number) => string) {
    return {
        animation: false,
        textStyle: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
        grid: { left: 56, right: 16, top: 36, bottom: 28 },
        legend: { top: 0, left: 0, textStyle: { color: INK }, icon: 'roundRect', itemWidth: 12, itemHeight: 4 },
        tooltip: {
            trigger: 'axis' as const,
            backgroundColor: '#191919',
            borderColor: GRID,
            textStyle: { color: '#efefef' },
            valueFormatter: (v: unknown) => unit(Number(v))
        },
        xAxis: {
            type: 'category' as const,
            data: game.state!.history.map((_, i) => dateLabel(i + 1)),
            axisLine: { lineStyle: { color: '#474747' } },
            axisLabel: { color: INK },
            axisTick: { show: false }
        },
        yAxis: {
            type: 'value' as const,
            axisLabel: { color: INK, formatter: (v: number) => unit(v) },
            splitLine: { lineStyle: { color: GRID } }
        }
    };
}

function line(name: string, color: string, data: number[]) {
    return {
        name,
        type: 'line' as const,
        data,
        showSymbol: false,
        lineStyle: { width: 2, color },
        itemStyle: { color }
    };
}

function render() {
    const s = game.state;
    if (!s || !moneyChart || !shareChart) return;
    const h = s.history;
    moneyChart.setOption({
        ...base(money),
        series: [
            line(
                'Cash',
                '#338ced',
                h.map((x) => x.cash)
            ),
            line(
                'Revenue / mo',
                '#e76624',
                h.map((x) => x.revenue)
            ),
            line(
                'Profit / mo',
                '#00a888',
                h.map((x) => x.profit)
            )
        ]
    });
    shareChart.setOption({
        ...base((v) => `${v.toFixed(1)}%`),
        series: s.companies.map((c, i) =>
            line(
                c.isPlayer ? 'You' : c.name,
                hex(c.color),
                h.map((x) => +(x.shares[i] * 100).toFixed(2))
            )
        )
    });
}

onMounted(() => {
    moneyChart = echarts.init(moneyEl.value!);
    shareChart = echarts.init(shareEl.value!);
    observer = new ResizeObserver(() => {
        moneyChart?.resize();
        shareChart?.resize();
    });
    observer.observe(moneyEl.value!);
    render();
});
onBeforeUnmount(() => {
    observer?.disconnect();
    moneyChart?.dispose();
    shareChart?.dispose();
});
watch(() => game.state, render);

const grossMargin = computed(() => f.value.revenue - f.value.cogs);
const budgetRows = computed(() =>
    DEPTS.map((d) => ({
        ...d,
        share: p.value.budgetShare[d.id],
        funded: p.value.lastFunded[d.id],
        available: p.value.funds[d.id],
        spent: p.value.spent[d.id]
    }))
);
const sum = (key: 'budgetShare' | 'lastFunded' | 'funds' | 'spent') =>
    DEPT_IDS.reduce((total, d) => total + p.value[key][d], 0);
const budgetTotals = computed(() => ({
    share: sum('budgetShare'),
    funded: sum('lastFunded'),
    available: sum('funds'),
    spent: sum('spent')
}));

const lines = computed(() => [
    ['Revenue', f.value.revenue],
    ['Cost of goods sold', -f.value.cogs],
    ['Gross margin', f.value.revenue - f.value.cogs],
    ['Operating expenses (incl. initiatives)', -f.value.opex],
    ['Interest', -f.value.interest],
    ['Operating profit', f.value.profit]
]);
const cashLines = computed(() => [
    ['Collected from customers', f.value.collections],
    ['Paid for production', -f.value.productionCost],
    ['Running costs paid', -f.value.cashOpex],
    ['Initiatives and one-offs', -f.value.initiativeSpend],
    ['Interest paid', -f.value.interest],
    ['Loans drawn / repaid', f.value.financing]
]);
</script>

<template>
    <div class="modal-back" @click.self="game.panel = null">
        <div class="modal wide" role="dialog" aria-label="Financial report">
            <header>
                <h2>📈 Financial report</h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>

            <div class="report-grid">
                <div class="card">
                    <h3>Profit last month</h3>
                    <table>
                        <tr v-for="(l, i) in lines" :key="l[0]" :class="{ total: i === lines.length - 1 }">
                            <td>{{ l[0] }}</td>
                            <td class="r" :class="{ neg: (l[1] as number) < 0 }">{{ money(l[1] as number) }}</td>
                        </tr>
                    </table>
                </div>
                <div class="card">
                    <h3>Cash last month</h3>
                    <table>
                        <tr v-for="l in cashLines" :key="l[0]">
                            <td>{{ l[0] }}</td>
                            <td class="r" :class="{ neg: (l[1] as number) < 0 }">{{ money(l[1] as number) }}</td>
                        </tr>
                        <tr class="total">
                            <td>Cash in bank · debt</td>
                            <td class="r">{{ money(p.cash) }} · {{ money(p.debt) }}</td>
                        </tr>
                    </table>
                </div>
            </div>
            <p class="muted small">
                Profit is not cash: customers pay over time ({{ money(p.receivables) }} still owed to you) and stock is
                paid for when it is built.
            </p>

            <div class="card budgets">
                <h3>
                    Department budgets
                    <button class="link" @click="game.panel = 'budget'">Adjust</button>
                </h3>
                <table>
                    <thead>
                        <tr>
                            <th>Department</th>
                            <th class="r">Share of gross margin</th>
                            <th class="r">Added last month</th>
                            <th class="r">Available</th>
                            <th class="r">Spent to date</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="b in budgetRows" :key="b.id">
                            <td>{{ b.icon }} {{ b.name }}</td>
                            <td class="r">{{ Math.round(b.share * 100) }}%</td>
                            <td class="r">{{ money(b.funded) }}</td>
                            <td class="r">{{ money(b.available) }}</td>
                            <td class="r muted">{{ money(b.spent) }}</td>
                        </tr>
                        <tr class="total">
                            <td>Total</td>
                            <td class="r">{{ Math.round(budgetTotals.share * 100) }}%</td>
                            <td class="r">{{ money(budgetTotals.funded) }}</td>
                            <td class="r">{{ money(budgetTotals.available) }}</td>
                            <td class="r muted">{{ money(budgetTotals.spent) }}</td>
                        </tr>
                    </tbody>
                </table>
                <p class="muted small">
                    Gross margin last month was {{ money(grossMargin) }}
                    <template v-if="f.revenue > 0"
                        >({{ Math.round((grossMargin / f.revenue) * 100) }}% of revenue)</template
                    >. Each department's share of it is added to its fund every month, and unspent funds carry over.
                    Funds pay for department projects, local actions and the monthly marketing spend; production,
                    running costs, interest and one-off events are outside them.
                </p>
            </div>

            <h3>Cash, revenue and profit</h3>
            <div ref="moneyEl" class="chart"></div>
            <h3>Global market share</h3>
            <div ref="shareEl" class="chart"></div>
            <p v-if="!game.state!.history.length" class="muted small">Charts fill in as months pass.</p>
        </div>
    </div>
</template>
