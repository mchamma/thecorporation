import { COUNTRIES } from '../data/countries';
import { initiativeBlocker, initiativeCost } from '../engine/initiatives';
import { presentMarkets } from '../engine/market';
import { getPlayer } from '../engine/scoring';
import { applyCommand, createGame, tick } from '../engine/simulation';
import type { GameState, InitiativeEffect } from '../engine/types';

const TRACK_ORDER: InitiativeEffect[] = [
    'online_ads',
    'retail',
    'mass_media',
    'direct_store',
    'cost_engineering',
    'compliance',
    'distributors',
    'design',
    'performance',
    'word_of_mouth',
    'audit',
    'hubs',
    'emerging_ops',
    'automation',
    'ecosystem',
    'legal',
    'supply'
];

/** A simple expansion-minded CEO used for headless balance runs. */
export function botTurn(state: GameState, reserve = 600_000): GameState {
    let s = state;
    const attempt = (defId: InitiativeEffect, countryId?: string): boolean => {
        const p = getPlayer(s);
        if (initiativeBlocker(p, defId, countryId)) return false;
        if (p.cash - initiativeCost(p, defId, countryId) < reserve) return false;
        const r = applyCommand(s, { type: 'startInitiative', defId, countryId });
        if (r.ok) s = r.state;
        return r.ok;
    };

    if (s.pending) s = applyCommand(s, { type: 'resolveDecision', option: 0 }).state;
    if (s.budgetDue) {
        const shares = { growth: 0.4, product: 0.15, operations: 0.3, governance: 0.1 };
        s = applyCommand(s, { type: 'setBudgets', shares }).state;
    }

    const p = getPlayer(s);
    if (p.last.unitsDemanded > p.capacity * 0.85) attempt('capacity');
    if (p.product.ageMonths > 24) attempt('nextgen');
    // Company-wide tracks: only keep buying while the business is making money.
    if (p.last.profit > 0 || s.month < 3) for (const id of TRACK_ORDER) attempt(id);

    // Local tier: department actions in the biggest markets first.
    const present = presentMarkets(p);
    const locals: InitiativeEffect[] = [
        'warehouse',
        'localization',
        'tax_deal',
        'flagship',
        'assembly',
        'brand_partner'
    ];
    for (const id of present) for (const action of locals) attempt(action, id);
    for (const id of present) if (p.markets[id].awareness < 0.6) attempt('advertising', id);

    if (p.last.profit > 0 || s.month < 3) {
        for (const c of COUNTRIES) {
            if (!getPlayer(s).markets[c.id].present && attempt('entry', c.id)) break;
        }
    }
    return s;
}

export function runBot(seed: number, homeId = 'na', active = true): GameState {
    let s = createGame({ seed, homeId });
    while (s.status === 'playing') {
        if (active) s = botTurn(s);
        s = tick(s).state;
    }
    return s;
}
