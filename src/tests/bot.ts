import { COUNTRIES } from '../data/countries';
import { initiativeBlocker, initiativeCost, actionPlan, initiativeDuration } from '../engine/initiatives';
import { presentMarkets } from '../engine/market';
import { getPlayer } from '../engine/scoring';
import { teamFor, trainCost } from '../engine/staff';
import { isRegional } from '../engine/tracks';
import { applyCommand, createGame, tick } from '../engine/simulation';
import { idleCash, ipoChecks } from '../engine/stock';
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
        // Hire when the only thing in the way is the size of the team.
        for (let n = 0; n < 4; n++) {
            const why = initiativeBlocker(getPlayer(s), defId, countryId);
            // ...or when the team is so stretched that the work would take longer than planned.
            const slow =
                !why &&
                initiativeDuration(getPlayer(s), defId, countryId) > actionPlan(getPlayer(s), defId, countryId).months;
            if (!why?.includes('team of') && !slow) break;
            // Only grow the payroll when profit can carry it and cash is not tight.
            const now = getPlayer(s);
            if (now.last.profit < 250_000 || now.cash < reserve + 400_000) break;
            const r = applyCommand(s, { type: 'hire', team: teamFor(getPlayer(s), defId, countryId) });
            if (!r.ok) break;
            s = r.state;
        }
        // Train the team when its skill is what stands in the way, on the same terms as hiring.
        const stuck = initiativeBlocker(getPlayer(s), defId, countryId);
        if (stuck?.includes('team (this one is')) {
            const now = getPlayer(s);
            const team = teamFor(now, defId, countryId);
            if (now.last.profit >= 250_000 && now.cash >= reserve + 400_000 + trainCost(now, team))
                s = applyCommand(s, { type: 'train', team }).state;
            return false;
        }
        const p = getPlayer(s);
        if (initiativeBlocker(p, defId, countryId)) return false;
        // Do not pile work on a team that cannot carry it.
        if (initiativeDuration(p, defId, countryId) > actionPlan(p, defId, countryId).months * 1.5) return false;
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

    // Shareholders: list as soon as the company qualifies, and pay out cash the business does not need.
    if (!s.stock.public && ipoChecks(s, getPlayer(s)).every((c) => c.met))
        s = applyCommand(s, { type: 'launchIpo' }).state;
    const idle = idleCash(s, getPlayer(s));
    if (idle >= 1_000_000) s = applyCommand(s, { type: 'payDividend', amount: idle }).state;

    const p = getPlayer(s);
    // One big factory at home that ships everywhere, plus a local one wherever shipping has grown large.
    if (p.last.unitsDemanded > p.capacity * 0.85) attempt('capacity', p.homeId);
    for (const r of presentMarkets(p)) {
        const m = p.markets[r];
        if (r !== p.homeId && m.shipped > 6000 && m.shipped > m.capacity * 0.5) attempt('capacity', r);
    }
    if (p.product.ageMonths > 24) attempt('nextgen');
    // Company-wide tracks: only keep buying while the business is making money.
    if (p.last.profit > 0 || s.month < 3) {
        // Regional tracks are bought region by region, biggest home first; the rest once for the company.
        const regions = presentMarkets(p);
        for (const id of TRACK_ORDER) {
            if (isRegional(id)) for (const r of regions) attempt(id, r);
            else attempt(id);
        }
    }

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
