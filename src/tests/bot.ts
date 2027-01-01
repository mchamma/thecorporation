import { hireCost, salaryOf, supportNeed, teamKeys, totalPayroll } from '../engine/staff';
import { FUND_IDS, freeCash } from '../engine/budget';
import { RULES } from '../industries/consumer-electronics';
import { COUNTRIES } from '../data/countries';
import {
    actionPlan,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    NOBODY,
    projectCrew
} from '../engine/initiatives';
import { presentMarkets } from '../engine/market';
import { getPlayer } from '../engine/scoring';
import { teamFor, trainCost } from '../engine/staff';
import { isRegional } from '../engine/tracks';
import { applyCommand, createGame, tick } from '../engine/simulation';
import { equityBlocker, idleCash, ipoChecks } from '../engine/stock';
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
    'os',
    'ecosystem',
    'legal',
    'supply'
];

/** A simple expansion-minded CEO used for headless balance runs. */
/** `sellShares`: also raise equity when cash runs short, which is what a small home region needs to survive. */
export function botTurn(state: GameState, reserve = 600_000, sellShares = false): GameState {
    let s = state;
    const attempt = (defId: InitiativeEffect, countryId?: string): boolean => {
        // Hire when the team is too small to do the work in its planned time: as many as the job
        // needs, or as many as profit and cash can carry.
        const first = initiativeBlocker(getPlayer(s), defId, countryId);
        if ((!first || first.startsWith(NOBODY)) && defId !== 'line' && defId !== 'factory') {
            const now = getPlayer(s);
            const team = teamFor(now, defId, countryId);
            const size = now.staff[team] ?? 0;
            // Enough for one project at full speed; running several at once is allowed to be slower.
            const want = projectCrew(now, defId, countryId) - size;
            // Payroll is kept to a sensible share of sales once there are sales to speak of.
            const lean = totalPayroll(now) < 0.14 * now.last.revenue;
            const salary = salaryOf(now, team);
            const perHead = hireCost(now, team, 1, 1) + 6 * salary;
            // The first few people of a team come before profit: nothing happens without them.
            const founding = size < RULES.staff.step ? RULES.staff.step - size : 0;
            const byProfit = Math.floor(Math.max(0, now.last.profit - 100_000) / (2 * salary));
            const byCash = Math.floor(Math.max(0, now.cash - reserve - 200_000) / perHead);
            const people = Math.min(want, Math.max(founding, lean ? byProfit : 0), byCash);
            if (people > 0) {
                const r = applyCommand(s, { type: 'hire', team, people });
                if (r.ok) s = r.state;
            }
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
    // Cases on the Legal docket are contested, as the pop-up ones are.
    for (const c of getPlayer(s).claims ?? [])
        s = applyCommand(s, { type: 'answerClaim', uid: c.uid, settle: false }).state;
    if (s.budgetDue) {
        const shares = { growth: 0.4, product: 0.15, operations: 0.3, legal: 0.07, governance: 0.03 };
        s = applyCommand(s, { type: 'setBudgets', shares }).state;
    }
    // Fill every empty chief officer's seat: the experienced candidate, or the cheaper one if the fund is short.
    for (const dept of FUND_IDS) {
        if (getPlayer(s).officers[dept]) continue;
        for (const index of [1, 0]) {
            const r = applyCommand(s, { type: 'hireOfficer', dept, index });
            if (r.ok) {
                s = r.state;
                break;
            }
        }
    }

    // Shareholders: list as soon as the company qualifies, and pay out cash the business does not need.
    if (!s.stock.public && ipoChecks(s, getPlayer(s)).every((c) => c.met))
        s = applyCommand(s, { type: 'launchIpo' }).state;
    const idle = idleCash(s, getPlayer(s));
    if (idle >= 1_000_000) s = applyCommand(s, { type: 'payDividend', amount: idle }).state;

    // Until sales fill the funds, keep each department topped up from cash nobody else has a claim on.
    for (const d of FUND_IDS) {
        const now = getPlayer(s);
        if (now.funds[d] < 400_000 && freeCash(now) >= reserve + 400_000)
            s = applyCommand(s, { type: 'moveFunds', dept: d, amount: 400_000 }).state;
    }

    // Keep every team big enough for what it has built: a team left short is covered by consultants at three times the price.
    for (const key of teamKeys(getPlayer(s))) {
        const now = getPlayer(s);
        const gap = supportNeed(now, key) - (now.staff[key] ?? 0);
        if (gap > 0 && now.cash > reserve) {
            const r = applyCommand(s, { type: 'hire', team: key, people: gap });
            if (r.ok) s = r.state;
        }
    }

    if (sellShares && getPlayer(s).cash < 1_500_000 && !equityBlocker(s, 0.1))
        s = applyCommand(s, { type: 'raiseEquity', size: 0.1 }).state;

    const p = getPlayer(s);
    // Capacity: run more shifts first, then add lines, then build another factory. Home ships to
    // everyone; a region gets its own plant once enough is being shipped to it.
    const grow = (r: string) => {
        const m = getPlayer(s).markets[r];
        if (!m.factories) return attempt('factory', r);
        if (m.shifts < RULES.supply.shifts.max) {
            const up = applyCommand(s, { type: 'setShifts', countryId: r, shifts: m.shifts + 1 });
            if (up.ok) s = up.state;
            return up.ok;
        }
        return attempt('line', r) || attempt('factory', r);
    };
    if (p.last.unitsDemanded > p.capacity * 0.85) grow(p.homeId);
    for (const r of presentMarkets(p)) {
        const m = p.markets[r];
        if (r !== p.homeId && m.shipped > 4000 && m.shipped > m.capacity * 0.5) grow(r);
    }
    // A new phone starts from design work on the current one.
    if (p.product.ageMonths > 24)
        attempt((p.completed.design ?? 0) < RULES.newModel.needsDesign ? 'design' : 'nextgen');
    // Company-wide tracks: only keep buying while the business is making money.
    // Before the first profit the company lives off its runway: keep building while there is cash for it.
    const runway = p.cash > 1_500_000 && p.profitStreak === 0 && s.month < 30;
    if (p.last.profit > 0 || runway) {
        // Regional tracks are bought region by region, biggest home first; the rest once for the company.
        const regions = presentMarkets(p);
        for (const id of TRACK_ORDER) {
            if (isRegional(id)) for (const r of regions) attempt(id, r);
            else attempt(id);
        }
    }

    if (p.last.profit > 0) {
        for (const c of COUNTRIES) {
            if (!getPlayer(s).markets[c.id].present && attempt('entry', c.id)) break;
        }
    }
    return s;
}

export function runBot(seed: number, homeId = 'na', active = true): GameState {
    let s = createGame({ seed, homeId });
    // The game has no ending but being fired or going under: a run stops at the first share price milestone.
    while (s.status === 'playing' && s.month < 480 && !s.stock.milestones) {
        if (active) s = botTurn(s);
        s = tick(s).state;
    }
    return s;
}
