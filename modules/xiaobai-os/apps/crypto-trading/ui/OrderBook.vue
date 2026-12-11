<script setup lang="ts">
import { computed } from 'vue';
import type { Book } from '../../../domains/crypto-trading/types.js';
import { display } from '../../../domains/crypto-trading/money.js';
import { COPY } from '../copy.js';
const props = defineProps<{ book?: Book; price: string; change: string; base: string }>();
const emit = defineEmits<{ price: [value: string] }>();
const asks = computed(() => props.book?.asks.slice(0, 6).reverse() ?? []);
const bids = computed(() => props.book?.bids.slice(0, 6) ?? []);
const largest = computed(() => Math.max(1, ...[...asks.value, ...bids.value].map(row => Number(row[1]))));
</script>
<template>
    <section class="ct-book" :aria-label="COPY.orderBook">
        <div class="ct-book-label"><span>{{ COPY.price }}<small>USDT</small></span><span>{{ COPY.quantity }}<small>{{ base }}</small></span></div>
        <div class="ct-book-levels">
            <button v-for="(row, index) in asks.length ? asks : Array.from({ length: 6 }, () => null)" :key="index" type="button" class="ct-ask" :disabled="!row" :aria-label="row ? `${COPY.ask} ${display(row[0])}` : COPY.askLoading" @click="row && emit('price', row[0])"><i :style="{ width: row ? `${Number(row[1]) / largest * 100}%` : '0%' }" /><span>{{ row ? display(row[0]) : '—' }}</span><span>{{ row ? display(row[1], 5) : '—' }}</span></button>
        </div>
        <div class="ct-book-price" :class="Number(change) < 0 ? 'is-down' : 'is-up'">{{ price === '0' ? '—' : display(price) }}<small>{{ Number(change) > 0 ? '+' : '' }}{{ Number(change).toFixed(2) }}%</small></div>
        <div class="ct-book-levels">
            <button v-for="(row, index) in bids.length ? bids : Array.from({ length: 6 }, () => null)" :key="index" type="button" class="ct-bid" :disabled="!row" :aria-label="row ? `${COPY.bid} ${display(row[0])}` : COPY.bidLoading" @click="row && emit('price', row[0])"><i :style="{ width: row ? `${Number(row[1]) / largest * 100}%` : '0%' }" /><span>{{ row ? display(row[0]) : '—' }}</span><span>{{ row ? display(row[1], 5) : '—' }}</span></button>
        </div>
    </section>
</template>
