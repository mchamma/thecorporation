import { COUNTRIES } from '../data/countries';
import { creditLimit, takeLoan } from './finance';
import { INITIATIVE_BY_ID } from '../data/initiatives';
import PACE from '../rules/rivals.json';
import { initiativeBlocker, initiativeCost, startInitiative, timesCompleted } from './initiatives';
import { nextRandom, pick } from './random';
import { entryComplianceNeed, lvl } from './tracks';
import type { Company, GameState, InitiativeEffect } from './types';

const RESERVE = 800_000;

/** Months since this rival last opened a region (its home does not count). */
function sinceLastEntry(state: GameState, c: Company): number {
    let last = -Infinity;
    for (const k of COUNTRIES) {
        const m = c.markets[k.id];
        if (m.present && k.id !== c.homeId) last = Math.max(last, m.enteredMonth);
    }
    return state.month - last;
}

/**
 * Rivals are young companies too: they grow at a human pace (src/rules/rivals.json). Higher levels of
 * a track unlock with the years, and new regions come one at a time after the first few years.
 */
function paced(state: GameState, c: Company, defId: InitiativeEffect): boolean {
    if (defId === 'entry')
        return state.month >= PACE.firstEntryMonth && sinceLastEntry(state, c) >= PACE.monthsBetweenEntries;
    const def = INITIATIVE_BY_ID[defId];
    if (!def.levels) return true;
    const next = Math.min(timesCompleted(c, defId), PACE.levelUnlockMonths.length - 1);
    return state.month >= PACE.levelUnlockMonths[next];
}

function tryStart(state: GameState, c: Company, defId: InitiativeEffect, countryId?: string): boolean {
    if (!paced(state, c, defId)) return false;
    if (initiativeBlocker(c, defId, countryId)) return false;
    // Keep a few months of running costs in the bank; only open new markets when profitable.
    const reserve = defId === 'capacity' ? 300_000 : Math.max(RESERVE, c.last.cashOpex * 1.5);
    if (c.cash - initiativeCost(c, defId, countryId) < reserve) return false;
    if (defId === 'entry' && c.last.profit <= 0 && c.last.revenue > 0) return false;
    return startInitiative(state, c, defId, countryId) === null;
}

/** Simulated competitors use the same tracks, costs and cash limits as the player. */
export function runCompetitors(state: GameState): void {
    for (const c of state.companies) {
        if (c.isPlayer || c.bankrupt) continue;

        if (c.cash < 400_000 && c.debt + 1_000_000 <= creditLimit(c)) takeLoan(c, 1_000_000);
        // Advertising is switched off when money is tight and back on when it recovers.
        if (state.month % 3 === 0) c.marketingPaused = c.cash < RESERVE || c.last.profit < -200_000;
        for (let move = 0; move < PACE.movesPerMonth; move++) act(state, c);
    }
}

const UPGRADES: InitiativeEffect[] = [
    'online_ads',
    'mass_media',
    'retail',
    'distributors',
    'direct_store',
    'word_of_mouth',
    'design',
    'performance',
    'cost_engineering'
];

function act(state: GameState, c: Company): void {
    if (nextRandom(state) > PACE.moveChance || c.active.length >= 5) return;

    if (c.last.unitsDemanded > c.capacity * 0.9) {
        // Sold out: borrow for a new line if needed.
        const cost = initiativeCost(c, 'capacity');
        if (c.cash - cost < 300_000 && c.debt + 1_000_000 <= creditLimit(c)) takeLoan(c, 1_000_000);
        if (tryStart(state, c, 'capacity')) return;
    }

    if (c.product.ageMonths > 30 && tryStart(state, c, 'nextgen')) return;

    const roll = nextRandom(state);
    if (roll < 0.45) {
        const targets = COUNTRIES.filter((k) => !c.markets[k.id].present).slice(0, 5);
        if (targets.length) {
            const target = pick(state, targets).id;
            // A market next door needs a compliance office; one further away needs licences too.
            if (lvl(c, 'compliance') < entryComplianceNeed(c, target)) {
                if (tryStart(state, c, 'compliance')) return;
            } else if (tryStart(state, c, 'entry', target)) return;
        }
    }
    tryStart(state, c, pick(state, UPGRADES));
}
