<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { HQ_CITIES } from '../data/hq';
import { RIVAL_HQ } from '../data/rivalHq';
import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { effectiveAwareness, effectiveReach, isPrimed, marketPhase } from '../engine/market';
import { WorldMapRenderer, type CountryLabel, type Flight } from '../rendering/worldMap';
import { MAP_MODES, useGameStore } from '../stores/game';
import { initial, money, pct } from '../utils/format';

const game = useGameStore();
const host = ref<HTMLDivElement | null>(null);
const tip = ref<{ id: string | null; name: string; x: number; y: number } | null>(null);
let renderer: WorldMapRenderer | null = null;

const AVAILABLE = 0x2b5370;
/** Not entered, but you already sell next door: cheaper to open, starts better known. */
const PRIMED = 0x4f86a6;
// Cyan on navy: dim teal for a little, near-white for a lot.
const SEQUENTIAL = [0x0f5e8c, 0x1488c2, 0x22b4ea, 0x7fdcff, 0xe2f8ff];
const LOSS = [0x2b5370, 0x9a4f5e, 0xff6b6e];
const GAIN = [0x2b5370, 0x1c8fc7, 0x4fd8ff];

const MODES = MAP_MODES;

function mix(a: number, b: number, t: number): number {
    const ch = (shift: number) =>
        Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * t) << shift;
    return ch(16) | ch(8) | ch(0);
}

function ramp(stops: number[], t: number): number {
    const x = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
    const i = Math.floor(x);
    return mix(stops[i], stops[i + 1], x - i);
}

const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

/** Largest absolute monthly country profit, so the diverging scale stays readable as the firm grows. */
const profitScale = computed(() => {
    const p = game.player;
    if (!p) return 1;
    return Math.max(100_000, ...COUNTRIES.map((c) => Math.abs(p.markets[c.id].profit)));
});

function leader(countryId: string) {
    const s = game.state!;
    let best = null as null | (typeof s.companies)[number];
    for (const c of s.companies) {
        const share = c.markets[countryId].share;
        if (share > 0 && (!best || share > best.markets[countryId].share)) best = c;
    }
    return best;
}

/**
 * Supply against demand in a region, as a share of demand: below zero the region is short
 * (buyers turned away), above zero it has capacity to spare. The home region's exports count
 * against it; what a region is shipped counts for it.
 */
function supplyBalance(id: string): number {
    const p = game.player!;
    const pos = p.markets[id];
    const demand = Math.floor(pos.demand);
    if (!demand) return 0;
    const shippedOut =
        id === p.homeId ? COUNTRIES.reduce((sum, c) => sum + (c.id === id ? 0 : p.markets[c.id].shipped), 0) : 0;
    const supply = pos.capacity + pos.shipped - shippedOut;
    return Math.max(-1, Math.min(1, (supply - demand) / demand));
}
function supplyText(id: string): string {
    const b = supplyBalance(id);
    if (b <= -0.03) return `short ${pct(-b)}`;
    if (b >= 0.03) return `spare ${pct(b)}`;
    return 'balanced';
}

/** Dots beside the two figures of the Reach view: awareness and reach. */
const KNOWN = 0xf5a623;
const REACH = 0x7fd1ff;

function valueText(id: string): string {
    const p = game.player!;
    const pos = p.markets[id];
    switch (game.mapMode) {
        case 'share':
            return pos.present ? pct(pos.share) : '';
        case 'awareness':
            // Both figures are listed under the name instead.
            return '';
        case 'profit':
            return pos.present ? money(pos.profit) : '';
        // Every company's share is listed under the name instead.
        case 'competition':
            return '';
        case 'supply':
            return pos.present ? supplyText(id) : '';
    }
}

function update() {
    const s = game.state;
    const p = game.player;
    if (!renderer || !s || !p) return;
    const colors: Record<string, number> = {};
    const labels: Record<string, CountryLabel> = {};
    for (const c of COUNTRIES) {
        const pos = p.markets[c.id];
        let color = isPrimed(p, c.id) ? PRIMED : AVAILABLE;
        if (game.mapMode === 'competition') {
            const top = leader(c.id);
            if (top) color = top.color;
        } else if (pos.present) {
            if (game.mapMode === 'share') color = ramp(SEQUENTIAL, pos.share / 0.5);
            else if (game.mapMode === 'awareness') color = ramp(SEQUENTIAL, effectiveReach(p, c.id));
            else if (game.mapMode === 'supply') {
                const b = supplyBalance(c.id);
                color = ramp(b < 0 ? LOSS : GAIN, Math.abs(b));
            } else color = ramp(pos.profit < 0 ? LOSS : GAIN, Math.abs(pos.profit) / profitScale.value);
        }
        colors[c.id] = color;
        const value = valueText(c.id);
        // Rivals view: every company selling here, biggest first, as a dot in its colour and its share.
        const shares =
            game.mapMode === 'competition'
                ? s.companies
                      .filter((k) => k.markets[c.id].share > 0)
                      .sort((a, b) => b.markets[c.id].share - a.markets[c.id].share)
                      .map((k) => ({ color: k.color, text: pct(k.markets[c.id].share), letter: initial(k.name) }))
                : game.mapMode === 'awareness' && pos.present
                  ? // Reach view: both halves of selling here, always on show under the name.
                    [
                        { color: KNOWN, text: `aware ${pct(effectiveAwareness(p, c.id))}` },
                        { color: REACH, text: `reach ${pct(effectiveReach(p, c.id))}` }
                    ]
                  : [];
        labels[c.id] = {
            short: c.code,
            long: value ? `${c.code} ${value}` : c.code,
            // Headquarters: the company's own mark before the name.
            logo: c.id === p.homeId ? { color: p.color, letter: initial(p.name) } : undefined,
            pinned: pos.present || shares.length > 0,
            shares
        };
    }
    renderer.setColors(colors);
    renderer.setLabels(labels);
    // The headquarters city: the company's building, under its country's flag.
    const city = p.hq ? HQ_CITIES[p.hq] : undefined;
    const hqs = city ? [{ at: city.at, color: p.color, letter: initial(p.name), flag: city.flag }] : [];
    // The Rivals view also shows where each rival is run from.
    if (game.mapMode === 'competition')
        for (const k of s.companies) {
            const home = k.isPlayer ? undefined : RIVAL_HQ[k.id]?.[k.homeId];
            if (home) hqs.push({ at: home.at, color: k.color, letter: initial(k.name), flag: home.flag });
        }
    renderer.setHqs(hqs);
    // Rings pulse around the headquarters and over every region that builds phones.
    renderer.setBeacons(
        city?.at ?? null,
        COUNTRIES.filter((c) => p.markets[c.id].factories > 0).map((c) => c.id)
    );
    flights();
}

/**
 * What moves on the map. The company jet, carrying the company's mark and the CEO, flies from the home
 * region to every region being entered for as long as the entry runs. Ships carry stock from the home
 * region to every region it supplied last month: more stock, more ships.
 */
function flights() {
    const p = game.player;
    if (!renderer || !p) return;
    const logo = { color: p.color, letter: initial(p.name) };
    const label = p.ceo ? `CEO · ${p.ceo}` : 'CEO';
    const jets: Flight[] = p.active
        .filter((a) => a.defId === 'entry' && a.countryId)
        .map((a) => ({ kind: 'jet', from: p.homeId, to: a.countryId!, logo, label }));
    // A rival opening a market flies its own jet there, under its own mark.
    for (const k of game.state!.companies)
        if (!k.isPlayer && !k.bankrupt)
            for (const a of k.active)
                if (a.defId === 'entry' && a.countryId)
                    jets.push({
                        kind: 'jet',
                        from: k.homeId,
                        to: a.countryId,
                        logo: { color: k.color, letter: initial(k.name) },
                        label: k.name
                    });
    const ships: Flight[] = COUNTRIES.filter((c) => c.id !== p.homeId && p.markets[c.id].shipped > 0).map((c) => ({
        kind: 'ship',
        from: p.homeId,
        to: c.id,
        count: SHIP_LOADS.filter((n) => p.markets[c.id].shipped >= n).length
    }));
    renderer.setFlights([...jets, ...ships], game.speed > 0 && !game.blocked);
}
/** Phones shipped into a region in a month at which a first, second and third ship appears on its route. */
const SHIP_LOADS = [1, 5000, 20000];

function zoom(factor: number) {
    renderer?.zoomBy(factor);
}

const tipText = computed(() => {
    const t = tip.value;
    if (!t || !t.id) return '';
    const def = COUNTRY_BY_ID[t.id];
    if (!def) return `${t.name} — not a playable market`;
    const pos = game.player?.markets[t.id];
    const p = game.player!;
    if (!pos?.present)
        return isPrimed(p, def.id)
            ? `${def.name} — not entered. You sell nearby, so entry is cheaper and you start with some awareness.`
            : `${def.name} — not entered`;
    if (game.mapMode === 'supply')
        return `${def.name} — ${supplyText(def.id)}: ${Math.floor(pos.demand).toLocaleString('en-US')} wanted, ${pos.produced.toLocaleString('en-US')} made here, ${pos.shipped.toLocaleString('en-US')} shipped in, ${pos.units.toLocaleString('en-US')} sold`;
    return `${def.name} — ${marketPhase(p, def.id)}: share ${pct(pos.share)}, awareness ${pct(effectiveAwareness(p, def.id))}, reach ${pct(effectiveReach(p, def.id))}, profit ${money(pos.profit)}/mo`;
});

onMounted(async () => {
    const r = new WorldMapRenderer();
    renderer = r;
    await r.init(
        host.value!,
        COUNTRIES.map((c) => c.id),
        {
            onSelect: (id) => (game.selectedCountryId = id),
            onHover: (id, name, x, y) => (tip.value = id ? { id, name, x, y } : null)
        }
    );
    update();
    r.setSelected(game.selectedCountryId);
    if (game.player) r.focus(game.player.homeId);
});

onBeforeUnmount(() => {
    renderer?.destroy();
    renderer = null;
});

watch(() => [game.state, game.mapMode], update);
watch(() => [game.speed, game.blocked], flights);
watch(
    () => game.selectedCountryId,
    (id) => renderer?.setSelected(id)
);
</script>

<template>
    <div class="map-wrap">
        <div ref="host" class="map-canvas"></div>

        <div v-if="tipText" class="map-tip" :style="{ left: tip!.x + 14 + 'px', top: tip!.y + 14 + 'px' }">
            {{ tipText }}
        </div>

        <div class="map-tools">
            <div class="seg" role="group" aria-label="Map mode">
                <button
                    v-for="m in MODES"
                    :key="m.id"
                    :class="{ on: game.mapMode === m.id }"
                    @click="game.mapMode = m.id"
                >
                    {{ m.name }}
                </button>
            </div>
            <div class="legend">
                <template v-if="game.mapMode === 'share' || game.mapMode === 'awareness'">
                    <span>{{ game.mapMode === 'share' ? 'Share' : 'Reach' }} 0%</span>
                    <span
                        class="bar"
                        :style="{ background: `linear-gradient(90deg, ${SEQUENTIAL.map(hex).join(',')})` }"
                    ></span>
                    <span>{{ game.mapMode === 'share' ? '50%+' : '100%' }}</span>
                </template>
                <template v-else-if="game.mapMode === 'profit'">
                    <span>Loss</span>
                    <span
                        class="bar"
                        :style="{
                            background: `linear-gradient(90deg, ${hex(LOSS[2])}, ${hex(LOSS[0])}, ${hex(GAIN[2])})`
                        }"
                    ></span>
                    <span>Profit</span>
                </template>
                <template v-else-if="game.mapMode === 'supply'">
                    <span>Short</span>
                    <span
                        class="bar"
                        :style="{
                            background: `linear-gradient(90deg, ${hex(LOSS[2])}, ${hex(LOSS[0])}, ${hex(GAIN[2])})`
                        }"
                    ></span>
                    <span>Spare</span>
                </template>
                <template v-else>
                    <span v-for="c in game.state!.companies" :key="c.id" class="key">
                        <i class="logo" :style="{ background: hex(c.color) }">{{ initial(c.name) }}</i>{{
                            c.isPlayer ? 'You' : c.name
                        }}
                    </span>
                </template>
                <span class="key"><i :style="{ background: hex(AVAILABLE) }"></i>Not entered</span>
                <span class="key"><i :style="{ background: hex(PRIMED) }"></i>Nearby</span>
            </div>
        </div>

        <div class="zoom">
            <button aria-label="Zoom in" @click="zoom(1.5)">+</button>
            <button aria-label="Zoom out" @click="zoom(1 / 1.5)">−</button>
        </div>
    </div>
</template>
