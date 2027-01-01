<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { FUNDS } from '../data/initiatives';
import { boardFactors, boardTarget, monthsToFiring, MOODS, moodIndex } from '../engine/board';
import { FUND_IDS } from '../engine/budget';
import { marketingCost } from '../engine/market';
import { periodReport, type PeriodReport, type PeriodSummary } from '../engine/periods';
import { BAND_NAMES, SCRUTINY_KINDS } from '../engine/scrutiny';
import { headcount, payroll, staffIn, totalPayroll } from '../engine/staff';
import { earningsMultiple, fairPrice, idleCash, ipoChecks } from '../engine/stock';
import { scrutinyBand } from '../engine/tracks';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import { dateLabel, money, num, pct } from '../utils/format';

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

const game = useGameStore();
const moneyEl = ref<HTMLDivElement | null>(null);
const shareEl = ref<HTMLDivElement | null>(null);
const priceEl = ref<HTMLDivElement | null>(null);
let priceChart: echarts.ECharts | null = null;
let moneyChart: echarts.ECharts | null = null;
let shareChart: echarts.ECharts | null = null;
let observer: ResizeObserver | null = null;

const p = computed(() => game.player!);
const o = computed(() => game.objectives!);
const f = computed(() => p.value.last);
const INK = '#9c9c9c';
const GRID = '#303030';
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// --- Where the company stands today ---
const tiles = computed(() => [
    { label: 'Cash', value: money(p.value.cash), sub: `Debt ${money(p.value.debt)}`, bad: p.value.cash < 500_000 },
    {
        label: 'Share price',
        value: `$${o.value.price.toFixed(2)}`,
        sub: `Next milestone $${o.value.goal.toLocaleString('en-US')} · ${o.value.listed ? 'listed' : 'private'}`,
        met: o.value.priceMet
    },
    { label: 'Global share', value: pct(o.value.share, 1), sub: `${o.value.markets} of 5 regions` },
    { label: 'Profitable months', value: `${o.value.streak}`, sub: 'in a row' },
    { label: 'Employees', value: num(headcount(p.value)), sub: `Payroll ${money(totalPayroll(p.value))}/mo` },
    {
        label: 'Factory in use',
        value: p.value.capacity ? pct(f.value.production / p.value.capacity) : '—',
        sub: `${num(p.value.capacity)} units/mo`,
        bad: f.value.unitsDemanded > f.value.unitsSold * RULES.advisor.shortfall
    },
    {
        label: 'Advertising / mo',
        value: p.value.marketingPaused ? 'On hold' : money(marketingCost(p.value)),
        sub: `${p.value.active.length} project${p.value.active.length === 1 ? '' : 's'} running`,
        bad: p.value.marketingPaused
    }
]);

// --- The board ---
const board = computed(() => {
    const s = game.state!;
    const index = moodIndex(s.board.sentiment);
    const target = boardTarget(s, p.value);
    const value = Math.round(s.board.sentiment);
    return {
        ...MOODS[index],
        index,
        value,
        target,
        trend: target > value ? '▲ improving' : target < value ? '▼ worsening' : 'steady',
        heading: MOODS[moodIndex(target)].name.toLowerCase(),
        factors: boardFactors(s, p.value),
        countdown: index === 0 ? monthsToFiring(s) : null
    };
});

// --- The stock: price, listing and dividends ---
const stock = computed(() => {
    const s = game.state!;
    const fair = fairPrice(s, p.value);
    const checks = ipoChecks(s, p.value);
    const idle = idleCash(s, p.value);
    return {
        ...s.stock,
        fair,
        trend: fair > s.stock.price * 1.01 ? '▲ rising' : fair < s.stock.price * 0.99 ? '▼ falling' : 'steady',
        multiple: earningsMultiple(s, p.value),
        value: s.stock.price * s.stock.shares,
        checks,
        ready: checks.every((c) => c.met),
        raise: Math.round(s.stock.shares * RULES.stock.ipo.float * s.stock.price * (1 - RULES.stock.ipo.fees)),
        idle,
        payouts: [...new Set([idle, Math.floor(idle / 200_000) * 100_000])].filter((n) => n >= 100_000)
    };
});

// --- Performance: last quarter and last fiscal year ---
interface Row {
    name: string;
    now: string;
    before: string;
    dir: number;
    neg: boolean;
}
function rows(r: PeriodReport, months: number): Row[] {
    const shares = game.state!.stock.shares;
    // Earnings per share for the period, and the price against a full year of them.
    const eps = (s: PeriodSummary) => s.profit / shares;
    const pe = (s: PeriodSummary) => (s.profit > 0 ? s.priceEnd / ((eps(s) * 12) / months) : 0);
    const c = r.current;
    const b = r.previous;
    const make = (name: string, pick: (s: PeriodSummary) => number, show: (v: number) => string): Row => ({
        name,
        now: show(pick(c)),
        before: b ? show(pick(b)) : '—',
        // No arrow when the two figures read the same after rounding.
        dir: b && show(pick(c)) !== show(pick(b)) ? Math.sign(pick(c) - pick(b)) : 0,
        neg: pick(c) < 0
    });
    const margin = (s: PeriodSummary) => (s.revenue > 0 ? s.grossMargin / s.revenue : 0);
    return [
        make('Revenue', (s) => s.revenue, money),
        make('Gross margin', (s) => s.grossMargin, money),
        make('Gross margin %', margin, (v) => pct(v)),
        make('Operating profit', (s) => s.profit, money),
        make('Earnings per share (EPS)', eps, (v) => (v < 0 ? '−$' : '$') + Math.abs(v).toFixed(2)),
        make('P/E ratio at close', pe, (v) => (v > 0 ? v.toFixed(1) + '×' : '—')),
        make('Phones sold', (s) => s.units, num),
        make('Change in cash', (s) => s.cashChange, money),
        make(
            'Global share at close',
            (s) => s.shareEnd,
            (v) => pct(v, 1)
        ),
        make(
            'Share price at close',
            (s) => s.priceEnd,
            (v) => '$' + v.toFixed(2)
        )
    ];
}
const periods = computed(() => {
    const s = game.state!;
    const who = s.companies.findIndex((c) => c.isPlayer);
    // What this game began with, for the change in cash over its very first period.
    const startCash = RULES.playerCash[s.difficulty ?? 'normal'] ?? RULES.startCash;
    return [
        { heading: 'Last quarter', months: 3, report: periodReport(s.history, 3, who, startCash) },
        { heading: 'Last fiscal year', months: 12, report: periodReport(s.history, 12, who, startCash) }
    ].map((x) => ({ ...x, rows: rows(x.report, x.months) }));
});

const scrutiny = computed(() =>
    SCRUTINY_KINDS.map((k) => {
        const band = scrutinyBand(p.value, k.id);
        return { id: k.id, name: k.name, value: Math.round(p.value.scrutiny[k.id]), band, bandName: BAND_NAMES[band] };
    })
);

// --- Charts ---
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
            data: game.state!.history.map((_, i) => dateLabel(i)),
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
    if (!s || !moneyChart || !shareChart || !priceChart) return;
    const h = s.history;
    priceChart.setOption({
        ...base((v) => `$${v.toFixed(v < 10 ? 2 : 0)}`),
        legend: { show: false },
        series: [
            line(
                'Share price',
                '#338ced',
                h.map((x) => x.price)
            )
        ]
    });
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
    priceChart = echarts.init(priceEl.value!);
    observer = new ResizeObserver(() => {
        moneyChart?.resize();
        shareChart?.resize();
        priceChart?.resize();
    });
    observer.observe(moneyEl.value!);
    render();
});
onBeforeUnmount(() => {
    observer?.disconnect();
    moneyChart?.dispose();
    shareChart?.dispose();
    priceChart?.dispose();
});
watch(() => game.state, render);

// --- Budgets and last month's detail ---
const grossMargin = computed(() => f.value.revenue - f.value.cogs);
const budgetRows = computed(() =>
    FUNDS.map((d) => ({
        ...d,
        share: p.value.budgetShare[d.id],
        team: staffIn(p.value, d.id),
        payroll: payroll(p.value, d.id),
        funded: p.value.lastFunded[d.id],
        available: p.value.funds[d.id],
        spent: p.value.spent[d.id]
    }))
);
const sum = (key: 'budgetShare' | 'lastFunded' | 'funds' | 'spent') =>
    FUND_IDS.reduce((total, d) => total + p.value[key][d], 0);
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
    ['  of which payroll', -f.value.payroll],
    ...(f.value.consulting ? [['  of which consultants', -f.value.consulting]] : []),
    ...(f.value.firms ? [['  of which consulting firms', -f.value.firms]] : []),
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
        <div class="modal dash" role="dialog" aria-label="Executive dashboard">
            <header>
                <h2>📊 Executive dashboard</h2>
                <button class="btn icon" aria-label="Close" @click="game.panel = null">✕</button>
            </header>

            <div class="dash-tiles">
                <div v-for="t in tiles" :key="t.label" class="tile" :class="{ met: t.met }">
                    <label>{{ t.label }} {{ t.met ? '✓' : '' }}</label>
                    <b :class="{ neg: t.bad }">{{ t.value }}</b>
                    <span class="muted small">{{ t.sub }}</span>
                </div>
            </div>

            <div class="card board-card" :class="'mood' + board.index">
                <div class="board-face">{{ board.face }}</div>
                <div class="board-main">
                    <h3>The board is {{ board.name.toLowerCase() }}</h3>
                    <div class="muted small">
                        Confidence {{ board.value }} of 100 · {{ board.trend }}, heading to {{ board.heading }} ({{
                            board.target
                        }})
                    </div>
                    <p v-if="board.countdown !== null" class="warn">
                        The board will replace you in {{ board.countdown }} month{{ board.countdown === 1 ? '' : 's' }}
                        unless its mood improves.
                    </p>
                    <ul class="board-factors">
                        <li v-for="x in board.factors" :key="x.label">
                            <b :class="x.value < 0 ? 'neg' : 'done'">{{ x.value > 0 ? '+' : '' }}{{ x.value }}</b>
                            {{ x.label }} <span class="muted">· {{ x.detail }}</span>
                        </li>
                    </ul>
                    <div class="mood-scale" aria-hidden="true">
                        <span
                            v-for="(m, i) in MOODS"
                            :key="m.name"
                            :class="{ on: i === board.index }"
                            :title="m.name"
                            >{{ m.face }}</span
                        >
                    </div>
                </div>
            </div>

            <div class="card stock-card">
                <h3>
                    {{ stock.public ? 'Listed company' : 'Private company' }}
                    <span class="muted small"
                        >${{ stock.price.toFixed(2) }} a share · {{ stock.trend }} toward ${{ stock.fair.toFixed(2) }} ·
                        worth {{ money(stock.value) }} · investors pay {{ stock.multiple.toFixed(0) }}× annual
                        profit</span
                    >
                </h3>
                <template v-if="!stock.public">
                    <ul class="checks">
                        <li v-for="c in stock.checks" :key="c.label" :class="{ met: c.met }">
                            <span class="mark">{{ c.met ? '✓' : '○' }}</span> {{ c.label }}
                            <span class="muted">· {{ c.detail }}</span>
                        </li>
                    </ul>
                    <div class="row">
                        <button
                            class="btn primary"
                            :disabled="!stock.ready"
                            @click="game.command({ type: 'launchIpo' })"
                        >
                            🔔 Launch the IPO
                        </button>
                        <span class="muted small"
                            >Sells {{ Math.round(RULES.stock.ipo.float * 100) }}% new shares<template
                                v-if="stock.ready"
                            >
                                and raises about {{ money(stock.raise) }}</template
                            >. You can only win once listed.</span
                        >
                    </div>
                </template>
                <p v-else class="muted small">
                    Listed since {{ dateLabel(stock.ipoMonth ?? 0) }}. Hold ${{ o.goal.toLocaleString('en-US') }} or
                    more for {{ RULES.stock.holdMonths }} months to reach the next milestone ({{ stock.above }} so far,
                    {{ o.milestones }} reached).
                </p>
                <div class="row">
                    <button
                        v-for="n in stock.payouts"
                        :key="n"
                        class="btn"
                        @click="game.command({ type: 'payDividend', amount: n })"
                    >
                        Pay {{ money(n) }} dividend
                    </button>
                    <span class="muted small">
                        <template v-if="stock.idle"
                            >{{ money(stock.idle) }} of cash is idle. The board expects it paid out; a dividend lifts
                            its mood but takes the cash out of the share price.</template
                        >
                        <template v-else>No idle cash, so the board expects no dividend.</template>
                        Paid so far: {{ money(stock.dividends) }}.
                    </span>
                </div>
            </div>

            <div class="report-grid">
                <div v-for="x in periods" :key="x.heading" class="card">
                    <h3>
                        {{ x.heading }}
                        <span class="muted small"
                            >{{ x.report.label
                            }}{{
                                x.report.complete ? '' : ` so far · ${x.report.current.months} mo, not yet closed`
                            }}</span
                        >
                    </h3>
                    <table>
                        <thead>
                            <tr>
                                <th></th>
                                <th class="r">{{ x.report.label }}</th>
                                <th class="r muted">{{ x.report.previousLabel || 'Before' }}</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr v-for="r in x.rows" :key="r.name">
                                <td>{{ r.name }}</td>
                                <td class="r" :class="{ neg: r.neg }">
                                    <span v-if="r.dir" class="dir" :class="r.dir > 0 ? 'up' : 'down'">{{
                                        r.dir > 0 ? '▲' : '▼'
                                    }}</span>
                                    {{ r.now }}
                                </td>
                                <td class="r muted">{{ r.before }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </div>
            <p class="muted small">
                The fiscal year is the calendar year. Arrows compare with the period before. EPS is operating profit for
                the period divided by the shares in issue today; P/E is the closing share price against a full year of
                those earnings. Profit is not cash: customers pay over time ({{ money(p.receivables) }} still owed to
                you) and stock is paid for when it is built.
            </p>

            <h3>Share price</h3>
            <div ref="priceEl" class="chart short"></div>
            <h3>Cash, revenue and profit</h3>
            <div ref="moneyEl" class="chart"></div>
            <h3>Global market share</h3>
            <div ref="shareEl" class="chart"></div>
            <p v-if="!game.state!.history.length" class="muted small">Charts fill in as months pass.</p>

            <div class="card scrutiny-mini">
                <h3>
                    Scrutiny
                    <button class="link" @click="game.panel = 'governance'">Open Governance</button>
                </h3>
                <div class="dash-tiles three">
                    <div v-for="s in scrutiny" :key="s.id" class="tile" :class="'band' + s.band">
                        <label>{{ s.name }}</label>
                        <b
                            >{{ s.value }} <small>{{ s.bandName }}</small></b
                        >
                    </div>
                </div>
            </div>

            <div class="card budgets">
                <h3>
                    Department budgets
                    <button class="link" @click="game.panel = 'budget'">Adjust</button>
                </h3>
                <table>
                    <thead>
                        <tr>
                            <th>Department</th>
                            <th class="r">Team</th>
                            <th class="r">Payroll / mo</th>
                            <th class="r">Share of gross margin</th>
                            <th class="r">Added last month</th>
                            <th class="r">Available</th>
                            <th class="r">Spent to date</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="b in budgetRows" :key="b.id">
                            <td>{{ b.icon }} {{ b.name }}</td>
                            <td class="r">{{ b.team }}</td>
                            <td class="r">{{ money(b.payroll) }}</td>
                            <td class="r">{{ Math.round(b.share * 100) }}%</td>
                            <td class="r">{{ money(b.funded) }}</td>
                            <td class="r" :class="{ neg: b.available < 0 }">{{ money(b.available) }}</td>
                            <td class="r muted">{{ money(b.spent) }}</td>
                        </tr>
                        <tr class="total">
                            <td>Total</td>
                            <td class="r">{{ num(headcount(p)) }}</td>
                            <td class="r">{{ money(totalPayroll(p)) }}</td>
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
                    >. Each department's share of it is added to its fund every month, its payroll is taken out first,
                    and what is left carries over for projects.
                </p>
            </div>

            <section class="more">
                <h4>Last month in detail</h4>
                <div class="report-grid">
                    <div class="card">
                        <h3>Profit last month</h3>
                        <table>
                            <tbody>
                                <tr v-for="(l, i) in lines" :key="l[0]" :class="{ total: i === lines.length - 1 }">
                                    <td>{{ l[0] }}</td>
                                    <td class="r" :class="{ neg: (l[1] as number) < 0 }">
                                        {{ money(l[1] as number) }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <div class="card">
                        <h3>Cash last month</h3>
                        <table>
                            <tbody>
                                <tr v-for="l in cashLines" :key="l[0]">
                                    <td>{{ l[0] }}</td>
                                    <td class="r" :class="{ neg: (l[1] as number) < 0 }">
                                        {{ money(l[1] as number) }}
                                    </td>
                                </tr>
                                <tr class="total">
                                    <td>Cash in bank · debt</td>
                                    <td class="r">{{ money(p.cash) }} · {{ money(p.debt) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>
            </section>
        </div>
    </div>
</template>
