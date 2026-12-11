<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import * as echarts from 'echarts/core';
import { CandlestickChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, DataZoomComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { Candle } from '../../../domains/crypto-trading/types.js';
import { COPY } from '../copy.js';
echarts.use([CandlestickChart, BarChart, GridComponent, TooltipComponent, DataZoomComponent, CanvasRenderer]);
const props = defineProps<{ candles: Candle[]; interval: string }>();
const root = ref<HTMLElement | null>(null);
let chart: ReturnType<typeof echarts.init> | null = null;
let observer: ResizeObserver | null = null;
let zoomInitialized = false;
function update() {
    if (!chart || !root.value) { return; }
    const style = getComputedStyle(root.value), muted = style.getPropertyValue('--ct-muted'), line = style.getPropertyValue('--ct-line');
    chart.setOption({ animation: false, backgroundColor: 'transparent',
        tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, axisPointer: { type: 'cross' } },
        grid: [{ left: 8, right: 65, top: 12, height: '70%' }, { left: 8, right: 65, top: '79%', height: '10%' }],
        xAxis: [0, 1].map((index) => ({ type: 'category', gridIndex: index, data: props.candles.map(c => props.interval === '1d'
            ? new Date(c.time).toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
            : new Date(c.time).toLocaleString('zh-CN', { ...(props.interval === '4h' ? { month: '2-digit', day: '2-digit' } as const : {}), hour: '2-digit', minute: '2-digit' })),
            axisLine: { lineStyle: { color: line } }, axisTick: { show: false }, axisLabel: { show: index === 1, color: muted, fontSize: 10 } })),
        yAxis: [0, 1].map((index) => ({ scale: true, gridIndex: index, position: 'right', splitNumber: 4,
            splitLine: { show: index === 0, lineStyle: { color: line } }, axisLabel: { show: index === 0, color: muted, fontSize: 10 } })),
        ...(!zoomInitialized ? { dataZoom: [{ type: 'inside', xAxisIndex: [0, 1], start: 35, end: 100 }] } : {}),
        series: [{ type: 'candlestick', data: props.candles.map(c => [c.open, c.close, c.low, c.high]),
            itemStyle: { color: '#209a85', color0: '#d34e68', borderColor: '#209a85', borderColor0: '#d34e68' } },
        { type: 'bar', xAxisIndex: 1, yAxisIndex: 1, data: props.candles.map(c => ({ value: c.volume, itemStyle: { color: c.close >= c.open ? '#209a8566' : '#d34e6866' } })) }],
    });
    zoomInitialized = true;
}
onMounted(() => { chart = echarts.init(root.value!); observer = new ResizeObserver(() => { chart?.resize(); update(); }); observer.observe(root.value!); update(); });
watch(() => props.candles, update, { deep: true });
onBeforeUnmount(() => { observer?.disconnect(); chart?.dispose(); });
</script>
<template><div ref="root" class="ct-candles" role="img" :aria-label="COPY.chartLabel" /></template>
