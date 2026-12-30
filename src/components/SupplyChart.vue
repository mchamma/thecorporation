<script setup lang="ts">
import { LineChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useGameStore } from '../stores/game';
import { dateLabel, num } from '../utils/format';

echarts.use([LineChart, GridComponent, LegendComponent, TooltipComponent, CanvasRenderer]);

/** Supply against demand in one region, month by month, for the player. */
const props = defineProps<{ regionId: string; home: boolean }>();
const game = useGameStore();
const el = ref<HTMLDivElement>();
let chart: echarts.ECharts | null = null;

const INK = '#9c9c9c';
const GRID = '#303030';
const short = (v: number) => (Math.abs(v) >= 1000 ? `${Math.round(v / 100) / 10}k` : `${v}`);

/** The months this region has been selling, with their place in the game's history. */
const rows = computed(() =>
    (game.state?.history ?? [])
        .map((h, month) => ({ month, r: h.regions?.[props.regionId] }))
        .filter((x): x is { month: number; r: NonNullable<typeof x.r> } => !!x.r)
);

function area(name: string, color: string, data: number[]) {
    return {
        name,
        type: 'line' as const,
        stack: 'supply',
        data,
        showSymbol: false,
        lineStyle: { width: 1, color },
        itemStyle: { color },
        areaStyle: { color, opacity: 0.55 }
    };
}
function line(name: string, color: string, data: number[], dashed = false) {
    return {
        name,
        type: 'line' as const,
        data,
        showSymbol: false,
        lineStyle: { width: 2, color, type: dashed ? ('dashed' as const) : ('solid' as const) },
        itemStyle: { color }
    };
}

function render() {
    if (!chart) return;
    const data = rows.value;
    const series = [
        area(
            'Sold from the factory here',
            '#338ced',
            data.map((x) => x.r.local)
        )
    ];
    // Only regions that are shipped to have a second layer.
    if (!props.home)
        series.push(
            area(
                'Shipped in from home',
                '#00a888',
                data.map((x) => x.r.shipped)
            )
        );
    chart.setOption(
        {
            animation: false,
            textStyle: { fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif' },
            grid: { left: 44, right: 12, top: props.home ? 50 : 66, bottom: 26 },
            legend: {
                top: 0,
                left: 0,
                textStyle: { color: INK, fontSize: 11 },
                icon: 'roundRect',
                itemWidth: 12,
                itemHeight: 4,
                itemGap: 10
            },
            tooltip: {
                trigger: 'axis' as const,
                backgroundColor: '#191919',
                borderColor: GRID,
                textStyle: { color: '#efefef', fontSize: 12 },
                valueFormatter: (v: unknown) => `${num(Number(v))} units`,
                confine: true
            },
            xAxis: {
                type: 'category' as const,
                data: data.map((x) => dateLabel(x.month)),
                boundaryGap: false,
                axisLine: { lineStyle: { color: '#474747' } },
                axisLabel: { color: INK, fontSize: 11 },
                axisTick: { show: false }
            },
            yAxis: {
                type: 'value' as const,
                axisLabel: { color: INK, fontSize: 11, formatter: short },
                splitLine: { lineStyle: { color: GRID } }
            },
            series: [
                ...series,
                line(
                    'Demand',
                    '#e76624',
                    data.map((x) => x.r.demand)
                ),
                line(
                    'Factory capacity here',
                    '#9c9c9c',
                    data.map((x) => x.r.capacity),
                    true
                )
            ]
        },
        true
    );
}

const resize = () => chart?.resize();
onMounted(() => {
    chart = echarts.init(el.value!);
    render();
    window.addEventListener('resize', resize);
});
onBeforeUnmount(() => {
    window.removeEventListener('resize', resize);
    chart?.dispose();
});
watch([rows, () => props.regionId], render);
</script>

<template>
    <div>
        <div
            ref="el"
            class="chart supply"
            role="img"
            :aria-label="`Supply and demand by month: units sold from the local factory${home ? '' : ' and shipped in from home'}, against demand and factory capacity`"
        ></div>
        <p class="muted small">
            The filled area is what buyers here received. Where the orange demand line runs above it, buyers were turned
            away.
        </p>
    </div>
</template>
