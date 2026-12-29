import { COUNTRIES } from '../data/countries';
import { creditLimit, takeLoan } from './finance';
import { initiativeBlocker, initiativeCost, startInitiative } from './initiatives';
import { nextRandom, pick } from './random';
import { isRegulated, lvl } from './tracks';
import type { Company, GameState, InitiativeEffect } from './types';

const RESERVE = 800_000;

function tryStart(state: GameState, c: Company, defId: InitiativeEffect, countryId?: string): boolean {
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
        // Up to two moves a month, so a cash-rich rival keeps pace with an active player.
        for (let move = 0; move < 2; move++) act(state, c);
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
    if (nextRandom(state) > 0.6 || c.active.length >= 5) return;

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
            // Any new market needs a compliance office; a regulated one needs licences too.
            if (lvl(c, 'compliance') < (isRegulated(target) ? 2 : 1)) {
                if (tryStart(state, c, 'compliance')) return;
            } else if (tryStart(state, c, 'entry', target)) return;
        }
    }
    tryStart(state, c, pick(state, UPGRADES));
}
