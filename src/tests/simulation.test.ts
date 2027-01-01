import {
    boost,
    counterChance,
    loyaltyMood,
    marketRate,
    officerSalary,
    signingFee,
    updateOfficers
} from '../engine/officers';
import { awarenessRate } from '../engine/market';
import { periodReport } from '../engine/periods';
import { boardFactors, MOODS, moodIndex } from '../engine/board';
import {
    headcount,
    consultantBill,
    consultants,
    payroll,
    projectEta,
    salaryOf,
    sizeScale,
    skillOf,
    supportNeed,
    crewFor,
    crewShares,
    soloLoad,
    teamFor,
    totalPayroll,
    trainBlocker
} from '../engine/staff';
import { entryCompliance, isRegional, lvl, lvlAvg, lvlIn } from '../engine/tracks';
import { expectation, expectedPrice, idleCash, ipoChecks, referencePrice } from '../engine/stock';
import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../data/countries';
import {
    actionPlan,
    firmBlocker,
    firmOffer,
    initiativeBlocker,
    initiativeCost,
    cancelRefund,
    initiativeDuration,
    projectCrew
} from '../engine/initiatives';
import { awarenessCeiling, demandFrom, marketingCost, reachPlateau } from '../engine/market';
import { getPlayer, globalShare, objectives } from '../engine/scoring';
import { recallRisk } from '../engine/events';
import {
    fightOdds,
    localPressure,
    resolveCase,
    scrutinyPressure,
    updateCases,
    updateScrutiny
} from '../engine/scrutiny';
import { alerts } from '../engine/alerts';
import { applyCommand, createGame as newCompany, tick } from '../engine/simulation';
import ACTIONS from '../rules/actions.json';
import { factoryWorkers, lineOutput, shiftWages, syncCapacity } from '../engine/factory';
import { rivalShareOfSales } from '../engine/scoring';
import { discretionaryRate, discretionarySpend, loanOffer, planFor } from '../engine/finance';
import { termDebt } from '../engine/debt';
import { refreshedAge } from '../engine/product';
import { agingRate, annualInterestRate, trackAppeal } from '../engine/tracks';
import { freeCash } from '../engine/budget';
import { writeMemos } from '../engine/memos';
import { closeLag } from '../engine/books';
import type { Company, GameEvent, GameState } from '../engine/types';
import { RULES } from '../industries/consumer-electronics';
import { botTurn, runBot } from './bot';

/**
 * A company that is already up and running: known at home, teams of ten, two lines on two shifts.
 * Most rules are tested from here; the real start (nothing sold, small teams) has its own tests below.
 */
/**
 * Most tests are about something other than the chief officers, so their games start with all four
 * seats filled by people who cost nothing and change nothing.
 */
function seated(s: GameState): GameState {
    const p = getPlayer(s);
    const traits = {
        growth: 'brand',
        product: 'design',
        operations: 'cost',
        governance: 'banker',
        legal: 'compliance'
    } as const;
    for (const dept of ['growth', 'product', 'operations', 'governance', 'legal'] as const) {
        p.officers[dept] = {
            name: `Test ${dept}`,
            trait: traits[dept],
            tier: 1,
            strength: 0,
            rate: 0,
            pay: 'above',
            loyalty: 100,
            since: 0,
            onboarding: 0,
            low: 0
        };
    }
    p.candidates = {};
    return s;
}
const createGame = (opts: Parameters<typeof newCompany>[0]) => seated(newCompany(opts));

/** What a market entry asks for besides Compliance: an ERP system, and spare people at home to lend. */
function entryReady(p: Company): void {
    p.completed.audit = Math.max(1, p.completed.audit ?? 0);
    for (const d of ['growth', 'operations', 'governance'])
        p.staff[d + '@' + p.homeId] = (p.staff[d + '@' + p.homeId] ?? 0) + 20;
}

function established(s: GameState): GameState {
    const p = getPlayer(s);
    for (const key of Object.keys(p.staff)) p.staff[key] = 10;
    p.funds = { growth: 2_400_000, product: 800_000, operations: 960_000, legal: 400_000, governance: 400_000 };
    Object.assign(p.markets[p.homeId], { lines: 2, shifts: 2, awareness: 0.4, reach: 0.5 });
    syncCapacity(p);
    return s;
}

describe('simulation', () => {
    it('replays deterministically from the same seed', () => {
        expect(runBot(42)).toEqual(runBot(42));
        expect(runBot(42).history).not.toEqual(runBot(43).history);
        // Four whole games: allow for a slow machine.
    }, 30_000);

    it('does not mutate the input state', () => {
        const s = createGame({ seed: 1, homeId: 'na' });
        const copy = structuredClone(s);
        tick(s);
        applyCommand(s, { type: 'loan', amount: 1_000_000 });
        expect(s).toEqual(copy);
    });

    it('keeps market shares within bounds and sales within demand and stock', () => {
        let s = createGame({ seed: 7, homeId: 'eu' });
        for (let i = 0; i < 120 && s.status === 'playing'; i++) {
            s = tick(botTurn(s)).state;
            for (const c of COUNTRIES) {
                const sold = s.companies.reduce((sum, co) => sum + co.markets[c.id].units, 0);
                expect(sold).toBeLessThanOrEqual(s.demand[c.id]);
                for (const co of s.companies) {
                    const pos = co.markets[c.id];
                    expect(pos.share).toBeGreaterThanOrEqual(0);
                    expect(pos.share).toBeLessThanOrEqual(1);
                    expect(pos.units).toBeLessThanOrEqual(pos.demand);
                }
            }
            for (const co of s.companies) {
                expect(co.inventory).toBeGreaterThanOrEqual(0);
                expect(co.last.production).toBeLessThanOrEqual(co.capacity);
            }
        }
    });

    it('reconciles cash every month', () => {
        let s = createGame({ seed: 11, homeId: 'na' });
        for (let i = 0; i < 60 && s.status === 'playing'; i++) {
            const before = getPlayer(s).cash;
            s = tick(botTurn(s)).state;
            const p = getPlayer(s);
            const f = p.last;
            // Initiative spend and financing land between ticks; the month close covers the rest.
            expect(p.cash - before).toBe(
                f.collections +
                    f.localSavings -
                    f.productionCost -
                    f.cashOpex -
                    f.interest -
                    f.initiativeSpend +
                    f.financing
            );
        }
    });

    it('enforces initiative prerequisites and cash', () => {
        const s = established(createGame({ seed: 3, homeId: 'na' }));
        const p = getPlayer(s);
        expect(initiativeBlocker(p, 'entry', 'as')).toMatch(/Compliance level 2/);
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Compliance level 1/);
        expect(initiativeBlocker(p, 'entry', 'na')).toMatch(/Already operating/);
        p.completed['compliance@na'] = 1;
        entryReady(p);
        p.cash = 9_000_000;
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        const r = applyCommand(s, { type: 'startInitiative', defId: 'entry', countryId: 'eu' });
        expect(r.ok).toBe(true);
        expect(getPlayer(r.state).cash).toBeLessThan(p.cash);
        expect(applyCommand(r.state, { type: 'startInitiative', defId: 'entry', countryId: 'eu' }).ok).toBe(false);
    });

    it('respects the credit limit and price rules', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        expect(applyCommand(s, { type: 'loan', amount: 50_000_000 }).ok).toBe(false);
        expect(applyCommand(s, { type: 'setPriceOffset', countryId: 'na', offset: 5 }).ok).toBe(false);
        expect(applyCommand(s, { type: 'setPriceOffset', countryId: 'as', offset: 1 }).ok).toBe(false);
        const base = getPlayer(s).markets['na'].price;
        const tweaked = applyCommand(s, { type: 'setPriceOffset', countryId: 'na', offset: -2 });
        expect(tweaked.ok).toBe(true);
        expect(getPlayer(tweaked.state).markets['na'].price).toBeLessThan(base);
        const premium = applyCommand(s, { type: 'setPricePosition', position: 'premium' });
        expect(getPlayer(premium.state).markets['na'].price).toBeGreaterThan(base);
    });

    it('funds departments from a share of gross margin', () => {
        let s = established(createGame({ seed: 12, homeId: 'na' }));
        const shares = { growth: 0.3, product: 0.05, operations: 0.1, legal: 0.02, governance: 0.01 };
        // Day one: the funds are a split of the real starting cash, and cannot add up to more than it.
        const start = { growth: 2_000_000, product: 400_000, operations: 900_000, legal: 200_000, governance: 100_000 };
        expect(
            applyCommand(s, { type: 'setBudgets', shares, start: { ...start, growth: RULES.playerCash.normal } }).ok
        ).toBe(false);
        s = applyCommand(s, { type: 'setBudgets', shares, start }).state;
        expect(s.budgetDue).toBe(false);
        expect(getPlayer(s).funds).toEqual(start);
        expect(getPlayer(s).cash).toBe(RULES.playerCash.normal);
        // A fund can be raised later by any amount you have in cash, and lowered again.
        expect(freeCash(getPlayer(s))).toBe(RULES.playerCash.normal - 3_600_000);
        expect(
            applyCommand(s, { type: 'moveFunds', dept: 'product', amount: RULES.playerCash.normal + 100_000 }).ok
        ).toBe(false);
        expect(applyCommand(s, { type: 'moveFunds', dept: 'product', amount: 3_600_000 }).ok).toBe(true);
        s = applyCommand(s, { type: 'moveFunds', dept: 'product', amount: 100_000 }).state;
        expect(getPlayer(s).funds.product).toBe(500_000);
        expect(applyCommand(s, { type: 'moveFunds', dept: 'product', amount: -600_000 }).ok).toBe(false);
        s = applyCommand(s, { type: 'moveFunds', dept: 'product', amount: -100_000 }).state;
        expect(getPlayer(s).funds.product).toBe(400_000);
        expect(getPlayer(s).cash).toBe(RULES.playerCash.normal);
        expect(initiativeBlocker(getPlayer(s), 'design')).toMatch(/Over budget/);
        expect(applyCommand(s, { type: 'setBudgets', shares: { ...shares, product: 0.5, growth: 0.5 } }).ok).toBe(
            false
        );

        // Every month each fund receives its share of gross margin, and unspent money carries over.
        const before = getPlayer(s).funds.product;
        s = tick(s).state;
        let p = getPlayer(s);
        expect(p.lastFunded.product).toBe(Math.round((p.last.revenue - p.last.cogs) * 0.05));
        // Payroll is taken from the fund first.
        expect(p.funds.product).toBe(before + p.lastFunded.product - payroll(p, 'product'));

        // Shares can be changed at any time for free; existing funds are untouched.
        const raised = applyCommand(s, { type: 'setBudgets', shares: { ...shares, product: 0.3 } });
        expect(raised.ok).toBe(true);
        expect(getPlayer(raised.state).cash).toBe(p.cash);
        expect(getPlayer(raised.state).funds.product).toBe(p.funds.product);
        s = raised.state;
        for (let i = 0; i < 12 && initiativeBlocker(getPlayer(s), 'design'); i++) s = tick(s).state;
        const fund = getPlayer(s).funds.product;
        const spent = getPlayer(s).spent.product;
        s = applyCommand(s, { type: 'startInitiative', defId: 'design' }).state;
        p = getPlayer(s);
        expect(p.spent.product - spent).toBe(fund - p.funds.product);
        expect(p.spent.product - spent).toBeGreaterThan(0);
    });

    it('grows awareness and reach on their own after entry', () => {
        let s = createGame({ seed: 9, homeId: 'na' });
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state;
        s = applyCommand(s, { type: 'startInitiative', defId: 'mass_media', countryId: 'na' }).state;
        const before = { ...getPlayer(s).markets['na'] };
        for (let i = 0; i < 12; i++) s = tick(s).state;
        const after = getPlayer(s).markets['na'];
        expect(after.awareness).toBeGreaterThan(before.awareness);
        expect(after.reach).toBeGreaterThan(before.reach);
        expect(after.reach).toBeLessThanOrEqual(reachPlateau(getPlayer(s), 'na'));
    });

    it('buys track levels in order, at a rising price, with effects that depend on the market', () => {
        let s = established(createGame({ seed: 5, homeId: 'na' }));
        s = applyCommand(s, { type: 'loan', amount: 3_000_000 }).state;
        // Plenty of people, so the levels stay supported as sales grow.
        getPlayer(s).staff['growth@na'] = 100;
        const base = awarenessCeiling(getPlayer(s), 'na');
        const first = initiativeCost(getPlayer(s), 'online_ads', 'na');
        expect(marketingCost(getPlayer(s))).toBe(0);
        for (let level = 1; level <= 3; level++) {
            const r = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' });
            expect(r.ok).toBe(true);
            s = r.state;
            // One level at a time: the next cannot start while this one is being built.
            expect(initiativeBlocker(getPlayer(s), 'online_ads', 'na')).toMatch(/progress/);
            for (let i = 0; i < 6 && getPlayer(s).active.length; i++) s = tick(s).state;
            expect(getPlayer(s).completed['online_ads@na']).toBe(level);
            const p = getPlayer(s);
            p.cash = 9_000_000;
            p.funds.growth = 9_000_000;
            p.skill['growth@na'] = 2;
            p.marketingPaused = false;
        }
        const p = getPlayer(s);
        expect(initiativeBlocker(p, 'online_ads', 'na')).toMatch(/Fully upgraded/);
        // Levels work only in the region they were bought in.
        expect(awarenessCeiling(p, 'na') - base).toBeCloseTo(3 * RULES.tracks.adStrong);
        expect(awarenessCeiling(p, 'af') - base).toBeCloseTo(0);
        // Online ads work best in wealthy regions and half as well in emerging ones.
        p.completed['online_ads@af'] = 3;
        expect(awarenessCeiling(p, 'af') - base).toBeCloseTo(3 * RULES.tracks.adWeak);
        expect(marketingCost(p)).toBeGreaterThan(0);
        const fresh = getPlayer(createGame({ seed: 5, homeId: 'na' }));
        expect(initiativeCost(fresh, 'mass_media', 'na')).toBeGreaterThan(first);
        // A level costs more in a bigger region.
        expect(initiativeCost(fresh, 'online_ads', 'as')).toBeGreaterThan(first);
        expect(initiativeCost(fresh, 'online_ads', 'af')).toBeLessThan(first);
    });

    it('raises scrutiny with size and exposure, and lets Governance hold it down', () => {
        const s = established(createGame({ seed: 8, homeId: 'na' }));
        const p = getPlayer(s);
        // One market, no debt: a little pressure from law firms and auditors, none from regulators yet.
        expect(scrutinyPressure(s, p, 'lawsuits')).toBe(RULES.scrutiny.perMarket);
        expect(scrutinyPressure(s, p, 'auditors')).toBe(RULES.scrutiny.perMarket);
        p.debt = 3_000_000;
        const exposed = scrutinyPressure(s, p, 'auditors');
        expect(exposed).toBeGreaterThan(RULES.scrutiny.perMarket);
        p.completed.audit = 2;
        expect(scrutinyPressure(s, p, 'auditors')).toBe(Math.round(exposed * 0.5));

        // Meters drift toward their pressure month by month.
        p.scrutiny.auditors = 80;
        const next = getPlayer(tick(s).state);
        expect(next.scrutiny.auditors).toBeLessThan(80);
        expect(next.scrutiny.auditors).toBeGreaterThan(scrutinyPressure(s, p, 'auditors'));

        // Regulators at 60+ freeze new market entries.
        p.completed['compliance@na'] = 1;
        entryReady(p);
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        p.scrutiny.regulators = 65;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Regulators/);
    });

    it('warns about long-ignored problems, once for each kind of problem', () => {
        let s = createGame({ seed: 2, homeId: 'na' });
        const seen: string[] = [];
        // A passive CEO with a phone everyone has heard of: one line cannot keep up, and the phone ages.
        for (let i = 0; i < 119 && s.status === 'playing'; i++) {
            Object.assign(getPlayer(s).markets.na, { awareness: 0.9, reach: 0.9 });
            s = tick(s).state;
            if (s.warning) {
                expect(s.month).toBeGreaterThanOrEqual(RULES.advisor.quietMonths);
                seen.push(s.warning.kind);
                expect(s.warning.number).toBe(seen.length);
                const r = applyCommand(s, { type: 'dismissWarning' });
                expect(r.ok).toBe(true);
                s = r.state;
            }
        }
        expect(seen).toContain('capacity');
        expect(seen).toContain('maturity');
        expect(new Set(seen).size).toBe(seen.length);
        expect(applyCommand(s, { type: 'dismissWarning' }).ok).toBe(false);
    });

    it('has no deadline and no winning screen: a run reaches a milestone or ends in a loss', () => {
        for (const seed of [1, 2, 3]) {
            const s = runBot(seed);
            if (s.status === 'playing') expect(s.stock.milestones).toBe(1);
            else expect(s.endReason).not.toBe('');
        }
        // Three full games played to the end: some now run for decades of game time.
    }, 30_000);

    it('starts from nothing: no awareness, no sales, one line on one shift, and a runway that runs down', () => {
        let s = createGame({ seed: 4, homeId: 'na' });
        const p = getPlayer(s);
        // Normal starts the player with more than a rival; hard starts level.
        expect(p.cash).toBe(RULES.playerCash.normal);
        expect(getPlayer(createGame({ seed: 4, homeId: 'na', difficulty: 'hard' })).cash).toBe(RULES.startCash);
        expect(p.markets.na).toMatchObject({ awareness: 0, reach: 0, factories: 1, lines: 1, shifts: 1 });
        expect(Object.values(p.staff)).toEqual([
            RULES.staff.start,
            RULES.staff.start,
            RULES.staff.start,
            RULES.staff.start,
            RULES.staff.start
        ]);
        expect(s.stock.price * s.stock.shares).toBe(RULES.startCash);
        s = tick(s).state;
        // Word still gets around a little on its own, so the first sales are a trickle, not nothing.
        const first = getPlayer(s);
        expect(first.last.unitsSold).toBeGreaterThan(0);
        expect(first.last.unitsSold).toBeLessThan(100);
        expect(first.last.profit).toBeLessThan(0);
        expect(first.cash).toBeLessThan(RULES.playerCash.normal);
        // The board gives a young company time before losses count in full.
        const loss = boardFactors(s, first).find((f) => f.label === 'Profit')!;
        expect(loss.value).toBeGreaterThan(RULES.board.loss);
    });

    it('ends when the shares stay worthless, or when rivals take nearly every sale', () => {
        const E = RULES.end;
        let s = createGame({ seed: 4, homeId: 'na' });
        // Deep in debt with nothing coming in: the price sits on its floor.
        const p = getPlayer(s);
        p.cash = 3_000_000;
        p.debt = 9_000_000;
        p.markets.na.lines = 0;
        while (s.status === 'playing' && s.month < 40) s = tick(s).state;
        expect(s.status).toBe('lost');
        expect(s.endReason).toMatch(/worthless|obligations|fired/);

        // Rivals outselling you nine to one only counts once everyone has had time to get going.
        s = established(createGame({ seed: 4, homeId: 'na' }));
        getPlayer(s).cash = 50_000_000;
        for (const c of s.companies.slice(1)) c.last.unitsSold = 1_000_000;
        getPlayer(s).last.unitsSold = 10;
        expect(rivalShareOfSales(s)).toBeGreaterThan(E.rivalShareOfSales);
        s = tick(s).state;
        expect(s.squeezed).toBe(0);
        expect(s.status).toBe('playing');
    });

    it('a passive CEO does not win', () => {
        const s = runBot(5, 'na', false);
        expect(s.status).toBe('lost');
        expect(objectives(s).markets).toBe(1);
        expect(globalShare(s, getPlayer(s))).toBeLessThan(0.25);
        expect(s.stock.public).toBe(false);
    });
});

describe('executive dashboard periods', () => {
    it('reports the last closed quarter and fiscal year against the ones before', () => {
        const history = Array.from({ length: 26 }, (_, i) => ({
            cash: 1000 + i,
            revenue: 100,
            cogs: 60,
            profit: i < 12 ? 10 : 20,
            units: 5,
            price: 10 + i,
            shares: [i / 100],
            regions: {}
        }));
        const year = periodReport(history, 12, 0);
        expect(year.label).toBe('FY2021');
        expect(year.previousLabel).toBe('FY2020');
        expect(year.current.revenue).toBe(1200);
        expect(year.current.grossMargin).toBe(480);
        expect(year.current.profit).toBe(240);
        expect(year.previous!.profit).toBe(120);
        expect(year.current.cashChange).toBe(12);
        const quarter = periodReport(history, 3, 0);
        expect(quarter.label).toBe('Q4 2021');
        expect(quarter.current.units).toBe(15);
        expect(quarter.current.shareEnd).toBeCloseTo(0.23);
        const early = periodReport(history.slice(0, 2), 3, 0);
        expect(early.complete).toBe(false);
        expect(early.current.months).toBe(2);
        expect(early.previous).toBeNull();
    });
});

describe('product recalls', () => {
    it('are likelier after a launch and with Engineering short-staffed, and rarer with Product design', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        p.staff['product@hq'] = 20;
        expect(recallRisk(p)).toEqual({ mult: 1, reasons: [] });
        p.product = { generation: 2, baseAppeal: 70, ageMonths: 2 };
        expect(recallRisk(p).mult).toBe(RULES.recall.launchMult);
        p.completed.design = 2;
        expect(recallRisk(p).mult).toBeCloseTo(RULES.recall.launchMult * 0.5);
        p.staff['product@hq'] = 0;
        const risk = recallRisk(p);
        expect(risk.mult).toBeCloseTo(RULES.recall.launchMult * RULES.recall.shortStaffedMult * 0.5);
        expect(risk.reasons).toHaveLength(2);
        p.product.ageMonths = 12;
        p.staff['product@hq'] = 20;
        p.completed.design = 3;
        expect(recallRisk(p).mult).toBeCloseTo(0.25);
    });
});

describe('product design', () => {
    it('adds appeal and slows aging from launch, on top of the operating system', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        const na = COUNTRIES.find((c) => c.id === 'na')!;
        const before = trackAppeal(p, na);
        p.completed.design = 2;
        expect(trackAppeal(p, na)).toBe(before + 10);
        p.product.ageMonths = 10;
        expect(agingRate(p)).toBeCloseTo(0.9);
        // Past its peak the operating system counts as well, and the two multiply.
        p.completed.os = 3;
        p.product.ageMonths = 30;
        expect(agingRate(p)).toBeCloseTo(0.9 * 0.7);
    });
});

describe('a design refresh', () => {
    it('takes months off an aging phone, but never below its peak age', () => {
        expect(refreshedAge(30)).toBe(26);
        expect(refreshedAge(8)).toBe(6);
        // A phone still ramping up is left alone: making it younger would only lower its appeal.
        expect(refreshedAge(3)).toBe(3);
    });
});

describe('the operating system', () => {
    it('slows aging only once the phone is past its peak, and adds no appeal', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        const na = COUNTRIES.find((c) => c.id === 'na')!;
        const before = trackAppeal(p, na);
        p.completed.os = 3;
        expect(trackAppeal(p, na)).toBe(before);
        p.product.ageMonths = 10;
        expect(agingRate(p)).toBe(1);
        p.product.ageMonths = 30;
        expect(agingRate(p)).toBeCloseTo(0.7);
        const t = tick(s).state;
        expect(getPlayer(t).product.ageMonths).toBeCloseTo(30.7);
    });
});

describe('entering a new market', () => {
    it('waits until every chief officer has been hired', () => {
        const s = established(createGame({ seed: 4, homeId: 'na' }));
        const p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.growth = 50_000_000;
        p.completed['compliance@na'] = 3;
        entryReady(p);
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        // One empty seat anywhere holds it up, and the message names the seat.
        delete p.officers.governance;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/full leadership team: hire a CFO/);
        // Other Marketing work is not held up by it.
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
    });
});

describe('a consulting firm', () => {
    it('halves the time left on one running action, once, for a fee from the fund', () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.product = 50_000_000;
        p.staff['product@hq'] = 40;
        p.completed.design = 1;
        // Planned without the head start design work gives, so the job is a whole number of months.
        const N = RULES.newModel as { designSpeed: number };
        const speed = N.designSpeed;
        N.designSpeed = 0;
        s = applyCommand(s, { type: 'startInitiative', defId: 'nextgen' }).state;
        N.designSpeed = speed;
        p = getPlayer(s);
        const a = p.active.find((x) => x.defId === 'nextgen')!;
        const offer = firmOffer(p, a)!;
        expect(offer.from).toBe(projectEta(p, a));
        expect(offer.to).toBe(Math.ceil(offer.from * RULES.firm.speed));
        // A fresh job, halved: 40% of its price.
        expect(offer.fee).toBe(Math.ceil((a.cost * RULES.firm.costShare * 0.5) / 1000) * 1000);
        // With five months or fewer left, no firm is interested.
        expect(firmOffer(p, { ...a, work: a.people * RULES.firm.minMonths })).toBeNull();
        expect(firmOffer(p, { ...a, work: a.people * (RULES.firm.minMonths + 1) })).not.toBeNull();
        const fund = p.funds.product;
        const cash = p.cash;
        const done = applyCommand(s, { type: 'hireFirm', uid: a.uid });
        expect(done.ok).toBe(true);
        s = done.state;
        p = getPlayer(s);
        const b = p.active.find((x) => x.defId === 'nextgen')!;
        expect(projectEta(p, b)).toBe(offer.to);
        expect(fund - p.funds.product).toBe(offer.fee);
        expect(cash - p.cash).toBe(offer.fee);
        // Only once per action.
        expect(firmOffer(p, b)).toBeNull();
        expect(applyCommand(s, { type: 'hireFirm', uid: b.uid }).ok).toBe(false);
        // The fee is in that month's figures, and the rushed launch is riskier while it is new.
        s = tick(s).state;
        expect(getPlayer(s).last.firms).toBe(offer.fee);
        for (let m = 1; m < offer.to; m++) s = tick(s).state;
        p = getPlayer(s);
        expect(p.product.generation).toBe(2);
        expect(p.product.rushed).toBe(true);
        p.staff['product@hq'] = 200;
        p.completed.design = 0;
        expect(recallRisk(p).mult).toBe(RULES.recall.launchMult * RULES.recall.rushedMult);
        p.product.ageMonths = RULES.recall.launchMonths;
        expect(recallRisk(p).mult).toBe(1);
    });

    it('is not offered for construction, an empty team or an action about to finish', () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.growth = 50_000_000;
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state;
        p = getPlayer(s);
        const a = p.active[0];
        a.work = a.people;
        expect(firmOffer(p, a)).toBeNull();
        // A short job is not worth a firm's while.
        a.work = a.total;
        expect(firmBlocker(p, a)).toMatch(/more than 5 months left/);
        a.work = a.total = a.people * 8;
        // An empty team under a chief who is still settling in: nobody for the firm to work alongside.
        p.staff['growth@na'] = 0;
        p.officers.growth!.onboarding = 2;
        expect(firmBlocker(p, a)).toMatch(/Nobody is working/);
        p.officers.growth!.onboarding = 0;
        p.staff['growth@na'] = 10;
        p.funds.growth = 0;
        expect(firmBlocker(p, a)).toMatch(/Over budget/);
    });
});

describe('a new phone generation', () => {
    it('can always be followed by another', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        p.completed.nextgen = 7;
        p.cash = 50_000_000;
        p.funds.product = 50_000_000;
        p.staff['product@hq'] = 40;
        // A new phone starts from design work on the current one, and more of it makes the job quicker.
        expect(initiativeBlocker(p, 'nextgen')).toMatch(/Product design level 1/);
        const slow = actionPlan(p, 'nextgen').months;
        p.completed.design = 1;
        expect(initiativeBlocker(p, 'nextgen')).toBeNull();
        expect(actionPlan(p, 'nextgen').months).toBeCloseTo(slow * (1 - RULES.newModel.designSpeed));
        p.completed.nextgen = 2;
        const third = initiativeCost(p, 'nextgen');
        p.completed.nextgen = 7;
        expect(initiativeCost(p, 'nextgen')).toBe(third);
        // Law firms stop counting after the third.
        const at7 = scrutinyPressure(s, p, 'lawsuits');
        p.completed.nextgen = 3;
        expect(scrutinyPressure(s, p, 'lawsuits')).toBe(at7);
    });

    it('starts hardware tracks again from zero, keeps Ecosystem, and re-fits at a discount', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        Object.assign(p.completed, { design: 2, performance: 1, ecosystem: 2 });
        p.cash = 50_000_000;
        p.funds.product = 50_000_000;
        p.staff['product@hq'] = 40;
        // What level 1 of Design costs the first time.
        const first = structuredClone(p);
        first.completed.design = 0;
        const full = initiativeCost(first, 'design');
        const fullMonths = actionPlan(first, 'design').months;
        let t = applyCommand(s, { type: 'startInitiative', defId: 'nextgen' }).state;
        for (let m = 0; m < 12 && getPlayer(t).product.generation === 1; m++) {
            t = tick(t).state;
            if (t.pending) t = applyCommand(t, { type: 'resolveDecision', option: 0 }).state;
            if (t.warning) t = applyCommand(t, { type: 'dismissWarning' }).state;
        }
        const q = getPlayer(t);
        expect(q.product.generation).toBe(2);
        expect([lvl(q, 'design'), lvl(q, 'performance'), lvl(q, 'ecosystem')]).toEqual([0, 0, 2]);
        expect(q.refit).toEqual({ design: 2, performance: 1 });
        // Level 1 again, for the new phone: half the price and half the time.
        expect(initiativeCost(q, 'design')).toBeCloseTo(full * RULES.newModel.refitCost);
        expect(actionPlan(q, 'design').months).toBe(Math.ceil(fullMonths * RULES.newModel.refitTime));
        expect(initiativeCost(q, 'ecosystem')).toBe(initiativeCost(p, 'ecosystem'));
    });
});

describe('scrutiny cases', () => {
    it('regulators bring cases region by region, where share is high and Compliance lags', () => {
        const s = createGame({ seed: 9, homeId: 'na' });
        const p = getPlayer(s);
        p.markets.eu.present = true;
        p.markets.na.share = 0.3;
        p.markets.eu.share = 0.3;
        p.markets.na.revenue = p.markets.eu.revenue = 4_000_000;
        p.completed['compliance@na'] = 3;
        entryReady(p);
        // Full pressure in Europe, a quarter of it at home: below the line where cases start.
        expect(localPressure(p, 'eu')).toBe(100);
        expect(localPressure(p, 'na')).toBe(25);
        expect(fightOdds(p, 'regulators', 'na')).toBeGreaterThan(fightOdds(p, 'regulators', 'eu'));
        let filed = 0;
        for (let m = 0; m < 60; m++) {
            s.month++;
            updateScrutiny(s, p, []);
            p.scrutiny.lawsuits = p.scrutiny.auditors = 0;
            // An ordinary case: it goes to the Legal docket and the game carries on.
            expect(s.pending).toBeNull();
            const c = p.claims?.[0];
            if (!c) continue;
            expect(c.kind).toBe('regulators');
            expect(c.countryId).toBe('eu');
            expect(c.title).toMatch(/in Europe$/);
            filed++;
            p.claims = [];
        }
        // Never twice in the same region inside the gap.
        expect(filed).toBeGreaterThan(0);
        expect(filed).toBeLessThanOrEqual(Math.ceil(60 / RULES.scrutiny.regionCaseGap));
    });

    it('every case waits on the Legal docket; one that bites into cash is marked major', () => {
        const S = RULES.scrutiny;
        const claim = () => ({
            uid: 99,
            kind: 'lawsuits' as const,
            title: 'Patent infringement lawsuit',
            text: '',
            amount: 200_000,
            fight: 'Fight',
            settle: 'Settle',
            left: S.answerMonths,
            total: S.answerMonths
        });
        const fresh = () => {
            const s = createGame({ seed: 5, homeId: 'na' });
            getPlayer(s).claims = [claim()];
            return s;
        };
        // Not on the watch list: a case to answer is shown in the News, with its actions.
        let s = fresh();
        expect(alerts(s, getPlayer(s)).find((a) => a.key === 'claim-99')).toBeUndefined();
        // Settled from the docket.
        const cash = getPlayer(s).cash;
        s = applyCommand(s, { type: 'answerClaim', uid: 99, settle: true }).state;
        expect(cash - getPlayer(s).cash).toBe(200_000);
        expect(getPlayer(s).claims).toHaveLength(0);
        // Contested from the docket: the ruling goes to the news without stopping the game.
        s = applyCommand(fresh(), { type: 'answerClaim', uid: 99, settle: false }).state;
        let p = getPlayer(s);
        expect(p.cases).toHaveLength(1);
        const events: { title: string }[] = [];
        for (let m = 0; m < S.caseMonths; m++) updateCases(s, p, events as never);
        expect(p.cases).toHaveLength(0);
        expect(s.pending).toBeNull();
        expect(events.some((e) => /you (won|lost)$/.test(e.title))).toBe(true);
        // Left unanswered, the lawyers settle it.
        s = fresh();
        p = getPlayer(s);
        const before = p.cash;
        for (let m = 0; m < S.answerMonths; m++) updateCases(s, p, []);
        expect(p.claims).toHaveLength(0);
        expect(before - p.cash).toBe(200_000);

        // Where a new case lands depends on how much of the cash it would take.
        const file = (cashOnHand: number) => {
            const g = createGame({ seed: 5, homeId: 'na' });
            const q = getPlayer(g);
            q.cash = cashOnHand;
            for (let m = 0; m < 300 && !g.pending && !q.claims?.length; m++) {
                g.month++;
                q.scrutiny.lawsuits = 90;
                q.scrutiny.regulators = q.scrutiny.auditors = 0;
                updateScrutiny(g, q, []);
            }
            return { pending: !!g.pending, claims: q.claims?.length ?? 0, major: !!q.claims?.[0]?.major };
        };
        expect(file(50_000_000)).toEqual({ pending: false, claims: 1, major: false });
        // A case that bites into cash no longer pops up: it goes to the docket too, marked major.
        expect(file(200_000)).toEqual({ pending: false, claims: 1, major: true });
    });

    it('settling pays the amount; contesting either costs nothing or costs more', () => {
        const state = createGame({ seed: 5, homeId: 'na' });
        const settle = structuredClone(state);
        const a = getPlayer(settle);
        resolveCase(a, 'lawsuits', 500_000, true);
        expect(getPlayer(state).cash - a.cash).toBe(500_000);

        const outcomes = new Set<number>();
        for (let seed = 1; seed <= 30; seed++) {
            const s = createGame({ seed, homeId: 'na' });
            const p = getPlayer(s);
            p.scrutiny.lawsuits = 50;
            const cash = p.cash;
            // Contesting costs nothing yet: the case sits in court, on the watch list, until the ruling.
            resolveCase(p, 'lawsuits', 500_000, false, 'Patent infringement lawsuit');
            expect(p.cash).toBe(cash);
            expect(alerts(s, p).map((x) => x.key)).toContain('case-lawsuits');
            for (let m = 1; m < RULES.scrutiny.caseMonths; m++) updateCases(s, p, []);
            expect(s.pending).toBeNull();
            expect(alerts(s, p).find((x) => x.key === 'case-lawsuits')!.tone).toBe('bad');
            // The ruling stops the game to say how it ended.
            updateCases(s, p, []);
            expect(s.pending!.id).toBe('verdict');
            expect(s.pending!.title).toMatch(cash === p.cash ? /you won/ : /you lost/);
            expect(p.cases).toHaveLength(0);
            outcomes.add(cash - p.cash);
            expect(p.scrutiny.lawsuits).toBe(cash === p.cash ? 40 : 60);
        }
        expect([...outcomes].sort((x, y) => x - y)).toEqual([0, 1_100_000]);
        expect(fightOdds(getPlayer(state), 'lawsuits')).toBeCloseTo(0.4);
    });
});

describe('the two Governance seats', () => {
    it('the CLO opens Compliance and Legal, the CFO opens Audit', () => {
        const s = newCompany({ seed: 6, homeId: 'na' });
        const p = getPlayer(s);
        p.cash = 20_000_000;
        p.funds.governance = p.funds.legal = 10_000_000;
        expect(p.candidates.legal).toHaveLength(3);
        expect(initiativeBlocker(p, 'compliance', 'na')).toMatch(/No CLO/);
        expect(initiativeBlocker(p, 'legal')).toMatch(/No CLO/);
        expect(initiativeBlocker(p, 'audit')).toMatch(/No CFO/);
        let t = applyCommand(s, { type: 'hireOfficer', dept: 'legal', index: 1 }).state;
        const q = getPlayer(t);
        expect(q.officers.legal).toBeDefined();
        expect(String(initiativeBlocker(q, 'compliance', 'na'))).not.toMatch(/No CLO/);
        expect(initiativeBlocker(q, 'audit')).toMatch(/No CFO/);
        // Both are paid from the Governance fund.
        expect(payroll(q, 'legal')).toBeGreaterThanOrEqual(officerSalary(q, 'legal'));
        expect(payroll(q, 'governance')).toBe(officerSalary(q, 'governance'));
        t = applyCommand(t, { type: 'hireOfficer', dept: 'governance', index: 1 }).state;
        expect(String(initiativeBlocker(getPlayer(t), 'audit'))).not.toMatch(/No CFO/);
        // A courtroom fighter improves the odds in a contested case.
        const r = getPlayer(t);
        r.officers.legal!.trait = 'compliance';
        const base = fightOdds(r, 'lawsuits');
        Object.assign(r.officers.legal!, { trait: 'litigator', strength: 0.1, onboarding: 0 });
        expect(fightOdds(r, 'lawsuits')).toBeCloseTo(base + 0.1);
    });
});

describe('long-term debt and equity', () => {
    it('a term loan is cheaper than the credit line and is repaid on a schedule', () => {
        let s = established(createGame({ seed: 4, homeId: 'na' }));
        const T = RULES.financing.term;
        expect(applyCommand(s, { type: 'termLoan', amount: 1_000_000 }).ok).toBe(false);
        getPlayer(s).completed.audit = 1;
        const cash = getPlayer(s).cash;
        const r = applyCommand(s, { type: 'termLoan', amount: 1_200_000 });
        expect(r.ok).toBe(true);
        s = r.state;
        const p = getPlayer(s);
        expect(p.cash).toBe(cash + 1_200_000);
        expect(p.debt).toBe(0);
        expect(termDebt(p)).toBe(1_200_000);
        expect(p.termLoans![0].rate).toBeCloseTo(annualInterestRate(p, s.month) - T.rateDiscount);
        // Too much is refused.
        expect(applyCommand(s, { type: 'termLoan', amount: 500_000_000 }).ok).toBe(false);
        s = tick(s).state;
        expect(termDebt(getPlayer(s))).toBe(1_200_000 - 1_200_000 / (T.years * 12));
        expect(getPlayer(s).termLoans![0].left).toBe(T.years * 12 - 1);
    });

    it('selling shares brings in cash, dilutes, and cannot be repeated at once', () => {
        let s = established(createGame({ seed: 4, homeId: 'na' }));
        s.stock.price = 2;
        const E = RULES.financing.equity;
        const before = { shares: s.stock.shares, cash: getPlayer(s).cash, board: s.board.sentiment };
        const r = applyCommand(s, { type: 'raiseEquity', size: 0.1 });
        expect(r.ok).toBe(true);
        s = r.state;
        expect(s.stock.shares).toBe(Math.round(before.shares * 1.1));
        expect(getPlayer(s).cash - before.cash).toBeCloseTo(before.shares * 0.1 * 2 * (1 - E.discount), -4);
        expect(s.board.sentiment).toBe(before.board - E.boardPerTenth);
        expect(applyCommand(s, { type: 'raiseEquity', size: 0.05 }).ok).toBe(false);
        expect(applyCommand(s, { type: 'raiseEquity', size: 0.5 }).ok).toBe(false);
    });
});

describe('board sentiment', () => {
    it('weighs a wide miss on the share price far more than a narrow one, and forgives slowly', () => {
        let s = established(createGame({ seed: 9, homeId: 'na' }));
        s.month = 60;
        const value = (price: number) => {
            s.stock.price = price;
            return boardFactors(s, getPlayer(s)).find((f) => f.label === 'Share price')!.value;
        };
        const fair = expectedPrice(s);
        expect(value(fair / 2)).toBe(-RULES.board.perHalving);
        expect(value(fair / 4)).toBe(-2 * RULES.board.perHalving);
        expect(value(fair / 1000)).toBe(-RULES.board.behind);
        // One month out of furious takes one month off the clock, not all of it.
        s.board = { sentiment: 5, furiousMonths: 4 };
        s.board.sentiment = 40;
        s = tick(s).state;
        expect(s.board.furiousMonths).toBe(3);
    });

    it('sours under sustained losses and fires the CEO after six furious months', () => {
        let s = established(createGame({ seed: 9, homeId: 'na' }));
        expect(MOODS[moodIndex(s.board.sentiment)].name).toBe('Happy');
        // A CEO with nothing to sell loses money every month.
        const p = getPlayer(s);
        p.markets.na.lines = 0;
        p.markets.na.inventory = 0;
        // Enough in the bank that the board acts before the money runs out.
        p.cash = 12_000_000;
        let furiousAt = 0;
        while (s.status === 'playing' && s.month < 59) {
            s = tick(s).state;
            if (!furiousAt && moodIndex(s.board.sentiment) === 0) furiousAt = s.month;
        }
        expect(s.status).toBe('lost');
        expect(s.endReason).toContain('fired');
        expect(s.month).toBe(furiousAt + RULES.board.fireMonths - 1);
    });

    it('stays out of the red zone for a competent CEO', () => {
        let s = createGame({ seed: 2, homeId: 'na' });
        let low = 100;
        while (s.status === 'playing' && !s.stock.milestones) {
            s = tick(botTurn(s)).state;
            low = Math.min(low, s.board.sentiment);
        }
        expect(s.stock.milestones).toBe(1);
        expect(low).toBeGreaterThan(RULES.board.bands[0]);
    });
});

describe('stock, IPO and dividends', () => {
    it('cannot list before the company qualifies, and reaches no milestone while private', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const r = applyCommand(s, { type: 'launchIpo' });
        expect(r.ok).toBe(false);
        expect(r.error).toContain('Not ready to list');
        s.stock.price = 500;
        s.stock.above = 12;
        expect(tick(s).state.stock.milestones ?? 0).toBe(0);
    });

    it('lists once every condition is met, raising cash for new shares', () => {
        let s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        s.stock.price = 30;
        p.profitStreak = 6;
        p.markets.eu.present = true;
        // Audit is bought once for the whole company.
        p.completed.audit = 2;
        expect(ipoChecks(s, p).every((c) => c.met)).toBe(false);
        p.completed.audit = 3;
        expect(ipoChecks(s, p).every((c) => c.met)).toBe(true);
        const cash = p.cash;
        s = applyCommand(s, { type: 'launchIpo' }).state;
        expect(s.stock.public).toBe(true);
        expect(s.stock.shares).toBe(RULES.stock.shares * 1.2);
        expect(getPlayer(s).cash - cash).toBe(RULES.stock.shares * 0.2 * 30 * 0.95);
        expect(applyCommand(s, { type: 'launchIpo' }).ok).toBe(false);
    });

    it('idle cash annoys the board until a dividend is paid', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        p.cash = 20_000_000;
        const idle = idleCash(s, p);
        expect(idle).toBe(15_000_000);
        expect(boardFactors(s, p).find((f) => f.label === 'Idle cash')!.value).toBe(-RULES.board.hoard);
        const after = applyCommand(s, { type: 'payDividend', amount: idle }).state;
        expect(getPlayer(after).cash).toBe(5_000_000);
        expect(after.stock.dividends).toBe(idle);
        expect(after.board.sentiment).toBeGreaterThan(s.board.sentiment);
        expect(boardFactors(after, getPlayer(after)).some((f) => f.label === 'Idle cash')).toBe(false);
    });

    it('holding the price reaches a milestone, and the game goes on to the next', () => {
        let s = createGame({ seed: 3, homeId: 'na' });
        s.stock.public = true;
        s.stock.price = 5000;
        s.stock.above = RULES.stock.holdMonths;
        expect(objectives(s).goal).toBe(100);
        s = tick(s).state;
        expect(s.status).toBe('playing');
        expect(s.stock.milestones).toBe(1);
        expect(s.pending?.id).toBe('milestone');
        expect(objectives(s).goal).toBe(250);
        s = applyCommand(s, { type: 'resolveDecision', option: 0 }).state;
        expect(s.pending).toBeNull();
        expect(s.stock.above).toBeLessThan(RULES.stock.holdMonths);
        // Past the listed milestones they keep doubling.
        s.stock.milestones = RULES.stock.milestones.length + 1;
        expect(objectives(s).goal).toBe(40_000);
    });

    it('the board expects a share of strong play, by home region and difficulty', () => {
        const at = (homeId: string, month: number, difficulty?: 'easy' | 'normal' | 'hard') => {
            const s = createGame({ seed: 1, homeId });
            s.month = month;
            if (difficulty) s.difficulty = difficulty;
            return s;
        };
        // Half of the reference on normal, most of it on hard, and never more than the reference.
        const s = at('na', 120);
        expect(expectedPrice(s)).toBeCloseTo(referencePrice(s) * 0.5);
        expect(expectedPrice(at('na', 120, 'hard'))).toBeGreaterThan(expectedPrice(s));
        expect(expectedPrice(at('na', 120, 'easy'))).toBeLessThan(expectedPrice(s));
        expect(expectedPrice(at('na', 120, 'hard'))).toBeLessThan(referencePrice(s));
        // A small home region is asked for less at the same date.
        expect(expectedPrice(at('af', 60))).toBeLessThan(expectedPrice(at('na', 60)));
        // It never falls, and it is still modest decades in.
        let before = 0;
        for (let m = 0; m <= 480; m += 6) {
            const now = expectedPrice(at('as', m));
            expect(now).toBeGreaterThanOrEqual(before);
            before = now;
        }
        expect(expectedPrice(at('na', 180))).toBeLessThan(250);
        expect(expectedPrice(at('na', 480))).toBeLessThan(500);
    });

    it('expects a profitable company to trade on a growth P/E, whatever the date', () => {
        let s = createGame({ seed: 5, homeId: 'na' });
        for (let i = 0; i < 13; i++) s = tick(s).state;
        const byDate = expectation(s);
        // Losing money, the date is the only yardstick.
        expect(byDate.basis).toBe('date');
        // A year of large profits: the shares should fetch the expected multiple of them.
        const pe = RULES.stock.expectedPE.normal;
        for (const h of s.history.slice(-12)) h.profit = 4_000_000;
        const eps = (12 * 4_000_000) / s.stock.shares;
        const byEarnings = expectation(s);
        expect(byEarnings).toMatchObject({ basis: 'earnings', pe });
        expect(byEarnings.price).toBeCloseTo(eps * pe);
        expect(expectedPrice(s)).toBeGreaterThan(byDate.price);
        // Harder games ask for a higher multiple.
        expect(expectation({ ...s, difficulty: 'hard' }).price).toBeGreaterThan(byEarnings.price);
    });

    it('the scripted CEO lists and then reaches the first share price milestone', () => {
        const s = runBot(2);
        expect(s.status).toBe('playing');
        expect(s.stock.milestones).toBe(1);
        expect(s.stock.ipoMonth).not.toBeNull();
        expect(s.stock.price).toBeGreaterThanOrEqual(RULES.stock.target);
    });
});

describe('headcount and payroll', () => {
    it('a higher level needs a more skilled team, which costs training now and salary for good', () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        const [entry, seasoned] = RULES.staff.skills;
        // One company-wide team (Engineering), three in the home region and Finance, all Entry Level.
        expect(headcount(p) - factoryWorkers(p, 'na')).toBe(50);
        expect(totalPayroll(p) - shiftWages(p, 'na')).toBe(50 * entry.salaryPerMonth);
        p.completed['retail@na'] = 1;
        p.cash = 9_000_000;
        expect(initiativeBlocker(p, 'retail', 'na')).toMatch(/Needs a Seasoned team \(this one is Entry Level\)/);

        // Training is paid per person from the fund and takes time; the team keeps working meanwhile.
        const fund = p.funds.growth;
        s = applyCommand(s, { type: 'train', team: 'growth@na' }).state;
        p = getPlayer(s);
        expect(fund - p.funds.growth).toBe(10 * seasoned.trainingCostPerPerson);
        expect(applyCommand(s, { type: 'train', team: 'growth@na' }).ok).toBe(false);
        expect(initiativeBlocker(p, 'retail', 'na')).toMatch(/Seasoned/);
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
        for (let m = 0; m < seasoned.trainingMonths; m++) s = tick(s).state;
        p = getPlayer(s);
        expect(skillOf(p, 'growth@na')).toBe(1);
        expect(initiativeBlocker(p, 'retail', 'na')).toBeNull();

        // The whole team is now on the higher salary, and hiring into it costs the training too.
        expect(tick(s).state.companies[0].last.payroll - shiftWages(p, 'na')).toBe(
            40 * entry.salaryPerMonth + 10 * seasoned.salaryPerMonth
        );
        const before = p.funds.growth;
        s = applyCommand(s, { type: 'hire', team: 'growth@na' }).state;
        expect(before - getPlayer(s).funds.growth).toBe(
            RULES.staff.step * (RULES.staff.hireCost + seasoned.trainingCostPerPerson)
        );
        // The crew sizes and skills come from src/rules/actions.json.
        expect(ACTIONS.design[1]).toEqual({ skill: 'Seasoned', people: 10, months: 3 });
    });

    it("layoffs cost severance at the team's salary, down to the last person", () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        const p = getPlayer(s);
        p.staff['product@hq'] = 20;
        p.skill['product@hq'] = 2;
        p.completed.design = 2;
        const cash = p.cash;
        s = applyCommand(s, { type: 'layOff', team: 'product@hq' }).state;
        expect(getPlayer(s).staff['product@hq']).toBe(20 - RULES.staff.step);
        expect(cash - getPlayer(s).cash).toBe(
            RULES.staff.step * RULES.staff.skills[2].salaryPerMonth * RULES.staff.severanceMonths
        );
        expect(s.board.sentiment).toBeLessThan(RULES.board.start);
        // Nothing stops a team being cut below what its levels need; an exact number can be let go.
        s = applyCommand(s, { type: 'layOff', team: 'product@hq', people: 13 }).state;
        expect(getPlayer(s).staff['product@hq']).toBe(2);
        expect(applyCommand(s, { type: 'layOff', team: 'product@hq' }).ok).toBe(false);
    });
});

describe('the crew on a project', () => {
    it("can be kept below the full crew, leaving the rest free for the team's other work", () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.growth = 50_000_000;
        p.completed = {};
        p.staff['growth@na'] = 6;
        const full = projectCrew(p, 'online_ads', 'na');
        // Bought with a crew of 2: it takes as long as two people take, and four stay free.
        const slow = initiativeDuration(p, 'online_ads', 'na', 2);
        expect(slow).toBe(Math.ceil((actionPlan(p, 'online_ads', 'na').months * full) / 2 - 1e-9));
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na', crew: 2 }).state;
        p = getPlayer(s);
        const a = p.active[0];
        expect(a.crew).toBe(2);
        expect(crewFor(p, a)).toBe(2);
        // A second project gets what the first does not use, not just half the team.
        expect(crewShares(p, 'growth@na', [full])).toEqual([2, Math.min(full, 4)]);
        // Turned back up to the full crew, and the limit is gone.
        s = applyCommand(s, { type: 'setCrew', uid: a.uid, crew: a.people }).state;
        p = getPlayer(s);
        expect(p.active[0].crew).toBeUndefined();
        expect(crewFor(p, p.active[0])).toBe(Math.min(a.people, 6));
        expect(applyCommand(s, { type: 'setCrew', uid: a.uid, crew: 0 }).ok).toBe(false);
        expect(applyCommand(s, { type: 'setCrew', uid: a.uid, crew: a.people + 1 }).ok).toBe(false);
    });
});

describe('cancelling a project', () => {
    it('gives back the share of the price not yet worked, to the cash and the fund', () => {
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.growth = 50_000_000;
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state;
        p = getPlayer(s);
        const a = p.active[0];
        // Untouched, all of it comes back.
        expect(cancelRefund(a)).toBe(a.cost);
        a.work = a.total / 4;
        const back = Math.floor(a.cost / 4 / 1000) * 1000;
        expect(cancelRefund(a)).toBe(back);
        const { cash } = p;
        const fund = p.funds.growth;
        s = applyCommand(s, { type: 'cancelInitiative', uid: a.uid }).state;
        p = getPlayer(s);
        expect(p.active).toHaveLength(0);
        expect(p.cash - cash).toBe(back);
        expect(p.funds.growth - fund).toBe(back);
        expect(p.completed['online_ads@na'] ?? 0).toBe(0);
        expect(applyCommand(s, { type: 'cancelInitiative', uid: a.uid }).ok).toBe(false);
        // It can be bought again afterwards.
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
    });
});

describe('discretionary spending', () => {
    it('spends part of a fund left idle, less with Audit and a settled CFO, and never early or past the cap', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        const D = RULES.discretionary;
        p.officers = {};
        p.funds.growth = 5_000_000;
        p.lastFunded.growth = 10_000_000;
        // Seed money is left alone for the first year.
        expect(discretionarySpend(p, 'growth', 0, D.graceMonths - 1)).toBe(0);
        // After that, a share of what the fund holds beyond its buffer.
        expect(discretionarySpend(p, 'growth', 0, D.graceMonths)).toBe((5_000_000 - D.floor) * D.rate);
        // The buffer is some months of what the department costs to run.
        expect(discretionarySpend(p, 'growth', 1_000_000, D.graceMonths)).toBe(
            (5_000_000 - D.bufferMonths * 1_000_000) * D.rate
        );
        expect(discretionarySpend(p, 'growth', 2_000_000, D.graceMonths)).toBe(0);
        // An ERP system tightens it.
        p.completed.audit = 1;
        expect(discretionaryRate(p)).toBeCloseTo(D.rate * (1 - D.perAudit));
        p.completed.audit = 0;
        // Never more than a share of what the fund was paid this month.
        p.lastFunded.growth = 1_000_000;
        expect(discretionarySpend(p, 'growth', 0, D.graceMonths)).toBe(1_000_000 * D.cap);
        p.lastFunded.growth = 0;
        expect(discretionarySpend(p, 'growth', 0, D.graceMonths)).toBe(0);
    });
});

describe('headcount and project time', () => {
    it('a project is people × months of work, shared between whatever the team is running', () => {
        let s = createGame({ seed: 6, homeId: 'na' });
        let p = getPlayer(s);
        p.cash = 20_000_000;
        p.funds.growth = 20_000_000;
        // Nobody on the team and a chief still settling in: the project cannot be bought.
        p.officers.growth!.onboarding = p.officers.product!.onboarding = 2;
        expect(initiativeBlocker(p, 'online_ads', 'na')).toMatch(
            /Nobody on this team yet: hire into North America Marketing/
        );
        expect(initiativeBlocker(p, 'design')).toMatch(/Nobody on this team yet: hire into Engineering/);
        // A settled chief does the work alone: at one person's pace, and one project at a time.
        p.officers.growth!.onboarding = p.officers.product!.onboarding = 0;
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(
            Math.ceil(actionPlan(p, 'online_ads', 'na').months * projectCrew(p, 'online_ads', 'na') - 1e-9)
        );
        const alone = getPlayer(
            applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state
        );
        expect(alone.active).toHaveLength(1);
        expect(initiativeBlocker(alone, 'mass_media', 'na')).toMatch(/your CMO is already running a project alone/);
        // The CTO's own project is not held up by the CMO's.
        expect(initiativeBlocker(alone, 'design')).toBeNull();
        // Hiring takes the project off the chief's hands and frees them for nothing: the team does the work.
        alone.staff['growth@na'] = 4;
        expect(initiativeBlocker(alone, 'mass_media', 'na')).toBeNull();
        // Training takes a project's place: the third of three, and a full slate leaves no room for it.
        alone.training['growth@na'] = 2;
        alone.active.push({ ...alone.active[0], uid: 901, defId: 'mass_media' });
        expect(initiativeBlocker(alone, 'word_of_mouth', 'na')).toMatch(
            /already running 3 projects, its training included/
        );
        delete alone.training['growth@na'];
        expect(initiativeBlocker(alone, 'word_of_mouth', 'na')).toBeNull();
        alone.active.push({ ...alone.active[0], uid: 902, defId: 'word_of_mouth' });
        expect(trainBlocker(alone, 'growth@na')).toMatch(/already running 3 projects: training takes the place of one/);
        // For a chief working alone, training under way is the one thing they carry.
        alone.active.length = 0;
        alone.staff['growth@na'] = 0;
        alone.training['growth@na'] = 2;
        expect(soloLoad(alone, 'growth')).toBe(1);
        expect(initiativeBlocker(alone, 'mass_media', 'na')).toMatch(/running a project alone, training included/);
        p.staff['growth@na'] = 1;
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(10);
        // Level 1 is planned for 5 people over 2 months. Fewer people take longer; more do not help.
        p.staff['growth@na'] = 2;
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(5);
        p.staff['growth@na'] = 5;
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(2);
        p.staff['growth@na'] = 100;
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(2);

        // A team of 5 running two 5-person projects splits itself: both take twice as long.
        p.staff['growth@na'] = 5;
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state;
        expect(initiativeDuration(getPlayer(s), 'retail', 'na')).toBe(4);
        s = applyCommand(s, { type: 'startInitiative', defId: 'retail', countryId: 'na' }).state;
        p = getPlayer(s);
        expect(p.active.map((a) => projectEta(p, a))).toEqual([4, 4]);
        // Hiring shows up at once in the time left.
        s = applyCommand(s, { type: 'hire', team: 'growth@na' }).state;
        p = getPlayer(s);
        expect(p.active.map((a) => projectEta(p, a))).toEqual([2, 2]);
        s = tick(tick(s).state).state;
        expect(getPlayer(s).completed['online_ads@na']).toBe(1);
        expect(getPlayer(s).completed['retail@na']).toBe(1);

        // Construction runs on its own schedule, whatever the size of the Operations team.
        p = getPlayer(s);
        p.staff['operations@na'] = 0;
        const months = initiativeDuration(p, 'line', 'na');
        expect(Number.isFinite(months)).toBe(true);
        s = applyCommand(s, { type: 'startInitiative', defId: 'line', countryId: 'na' }).state;
        p = getPlayer(s);
        expect(
            projectEta(
                p,
                p.active.find((a) => a.defId === 'line')!
            )
        ).toBe(months);
    });

    it("projects and upkeep grow with a region's sales; a team left too small is covered by consultants", () => {
        const P = RULES.staff.projects;
        let s = established(createGame({ seed: 6, homeId: 'na' }));
        let p = getPlayer(s);
        p.cash = 50_000_000;
        p.funds.growth = 50_000_000;
        // A small market: a level-1 project is its listed crew, and nothing built needs nobody.
        expect(sizeScale(p, 'growth@na')).toBe(1);
        expect(projectCrew(p, 'online_ads', 'na')).toBe(5);
        expect(supportNeed(p, 'growth@na')).toBe(supportNeed(p, 'product@hq'));
        // Four times the reference sales: four times the job, so the same ten people take four times as long.
        p.markets.na.revenue = 4 * P.salesPerScale.growth;
        expect(projectCrew(p, 'online_ads', 'na')).toBe(20);
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(4);
        // The size is fixed when the project starts.
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads', countryId: 'na' }).state;
        p = getPlayer(s);
        expect(p.active[0].people).toBe(20);
        p.markets.na.revenue = 40 * P.salesPerScale.growth;
        expect(p.active[0].total).toBe(40);
        expect(projectEta(p, p.active[0])).toBe(4);

        // Six levels built in a market at four times the reference need 6 × 0.5 × 4 people.
        p.active = [];
        p.markets.na.revenue = 4 * P.salesPerScale.growth;
        p.completed['online_ads@na'] = 3;
        p.completed['retail@na'] = 3;
        expect(supportNeed(p, 'growth@na')).toBe(6 * P.supportPerLevel * 4);
        // An exact number can be hired.
        s = applyCommand(s, { type: 'hire', team: 'growth@na', people: 2 }).state;
        p = getPlayer(s);
        expect(p.staff['growth@na']).toBe(12);
        expect(consultants(p, 'growth@na')).toBe(0);

        // Cut below that, nothing is lost: consultants fill the gap at three times the salary, from the fund.
        p.staff['growth@na'] = 1;
        p.markets.na.inventory = 0;
        p.markets.na.forecast = 0;
        const held = () => getPlayer(s).completed['online_ads@na'] + getPlayer(s).completed['retail@na'];
        const short = consultants(p, 'growth@na');
        expect(short).toBeGreaterThan(0);
        expect(short).toBe(supportNeed(p, 'growth@na') - 1);
        const bill = consultantBill(p, 'growth');
        expect(bill).toBe(short * salaryOf(p, 'growth@na') * P.consultantMultiple);
        expect(consultantBill(p)).toBe(bill);
        const fund = p.funds.growth;
        s = tick(s).state;
        p = getPlayer(s);
        expect(s.log.some((e) => e.title.startsWith('Consultants brought in'))).toBe(true);
        // The month is billed on the sales it closed with, so only the rate is fixed here.
        const charged = p.last.consulting!;
        expect(charged).toBeGreaterThan(0);
        expect(charged % (salaryOf(p, 'growth@na') * P.consultantMultiple)).toBe(0);
        expect(fund + p.lastFunded.growth - p.funds.growth).toBeGreaterThanOrEqual(charged);
        // It is reported as an internal memo with a way to the team, not as a warning that stops the clock.
        const memo = s.log.find((e) => e.title.startsWith('Consultants brought in'))!;
        expect(memo.cat).toBe('memo');
        expect(memo.go?.tile).toBe('team');
        expect(alerts(s, p).some((a) => a.key.startsWith('short-'))).toBe(false);
        for (let m = 0; m < 8; m++) s = tick(s).state;
        expect(held()).toBe(6);
        // Staffed again, the consultants go and so does the bill.
        getPlayer(s).staff['growth@na'] = 100;
        s = tick(s).state;
        expect(getPlayer(s).last.consulting).toBe(0);
        expect(consultants(getPlayer(s), 'growth@na')).toBe(0);
        expect(held()).toBe(6);
    });

    it('a new company borrows at 15%; controls and years in business bring the rate down', () => {
        const L = RULES.lending;
        const s = established(createGame({ seed: 6, homeId: 'na' }));
        const p = getPlayer(s);
        expect(annualInterestRate(p, 0)).toBeCloseTo(0.15);
        p.completed['compliance@na'] = 2;
        entryReady(p);
        p.completed.audit = 1;
        expect(annualInterestRate(p, 0)).toBeCloseTo(0.15 - 2 * L.perComplianceLevel - L.perAuditLevel);
        expect(annualInterestRate(p, 36)).toBeCloseTo(
            0.15 - 2 * L.perComplianceLevel - L.perAuditLevel - 3 * L.perYearInBusiness
        );
        p.completed['compliance@na'] = 3;
        entryReady(p);
        p.completed.audit = 3;
        expect(annualInterestRate(p, 240)).toBeCloseTo(L.minInterestRate);

        // Short of cash for a purchase: the bank offers the difference, rounded up, within the credit line.
        p.cash = 1_000_000;
        p.debt = 0;
        const offer = loanOffer(p, 0, 1_450_000);
        expect(offer.amount).toBe(500_000);
        expect(offer.monthly).toBe(Math.round((500_000 * annualInterestRate(p, 0)) / 12));
        expect(offer.refused).toBe('');
        expect(loanOffer(p, 0, 900_000).amount).toBe(0);
        expect(loanOffer(p, 0, 50_000_000).refused).toMatch(/lend only/);

        // Factories and lines are capital expenditure: cash or a loan pays for them, never the Operations fund.
        p.funds.operations = 100_000;
        p.staff['operations@na'] = 20;
        expect(initiativeBlocker(p, 'automation', 'na')).toMatch(/Over budget/);
        expect(initiativeBlocker(p, 'factory', 'na')).toBe('Not enough cash');
        const borrowed = applyCommand(s, {
            type: 'loan',
            amount: loanOffer(p, 0, initiativeCost(p, 'factory', 'na')).amount
        });
        const built = applyCommand(borrowed.state, { type: 'startInitiative', defId: 'factory', countryId: 'na' });
        expect(built.ok).toBe(true);
        expect(getPlayer(built.state).funds.operations).toBe(100_000);
        expect(getPlayer(built.state).active.map((a) => a.defId)).toEqual(['factory']);
    });

    it('market entry is run by the home team', () => {
        const s = createGame({ seed: 6, homeId: 'na' });
        const p = getPlayer(s);
        p.completed['compliance@na'] = 1;
        entryReady(p);
        p.cash = 20_000_000;
        p.staff['growth@na'] = 0;
        // The crew is lent for the whole job: without it the entry cannot start, and with it it runs at full speed.
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Needs 10 free people on your home Marketing team/);
        p.staff['growth@na'] = 20;
        p.funds.growth = 10_000_000;
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        expect(initiativeDuration(p, 'entry', 'eu')).toBe(5);
    });
});

describe('regional departments', () => {
    it('builds Growth, Operations and Governance region by region, and Engineering once', () => {
        let s = established(createGame({ seed: 7, homeId: 'na' }));
        const p = getPlayer(s);
        p.cash = 20_000_000;
        p.funds.growth = p.funds.governance = p.funds.legal = p.funds.product = 20_000_000;
        // Regional tracks need a region you sell in; Engineering does not take one.
        expect(initiativeBlocker(p, 'online_ads')).toMatch(/Pick a region/);
        expect(initiativeBlocker(p, 'online_ads', 'eu')).toMatch(/Enter this market/);
        expect(initiativeBlocker(p, 'design')).toBeNull();
        expect(initiativeBlocker(p, 'emerging_ops', 'na')).toMatch(/emerging/);

        // Compliance is regional: its company-wide effects use the average across regions, rounded down.
        p.completed['compliance@na'] = 2;
        entryReady(p);
        expect(lvl(p, 'compliance')).toBe(2);
        s = applyCommand(s, { type: 'startInitiative', defId: 'entry', countryId: 'eu' }).state;
        while (getPlayer(s).active.length) s = tick(s).state;
        const q = getPlayer(s);
        expect(q.markets.eu.present).toBe(true);
        expect(lvlIn(q, 'compliance', 'eu')).toBe(0);
        expect(lvlAvg(q, 'compliance')).toBe(1);
        expect(lvl(q, 'compliance')).toBe(1);
        // Where you may expand depends on Compliance at home only, so a new region closes no doors.
        expect(entryCompliance(q)).toBe(2);
        expect(initiativeBlocker(q, 'entry', 'as') ?? '').not.toMatch(/Compliance/);
        // Legal and Audit are bought once, by the home Governance team, and need no region.
        expect(isRegional('compliance')).toBe(true);
        expect(isRegional('audit')).toBe(false);
        expect(teamFor(q, 'legal', 'eu')).toBe('governance@na');
        q.completed.legal = 2;
        expect(lvlIn(q, 'legal', 'eu')).toBe(2);
        expect(lvl(q, 'legal')).toBe(2);

        // The new region arrives with its own three teams, and their payroll.
        for (const d of ['growth', 'operations', 'governance']) expect(q.staff[`${d}@eu`]).toBe(RULES.staff.start);
        // 40 at home to begin with, and the 60 added to Marketing, Operations and Legal for the entry in this test.
        expect(headcount(q) - factoryWorkers(q, 'na')).toBe(110 + 3 * RULES.staff.start);
    });
});

describe('regional supply', () => {
    it('each region sells from its own factory, and the home region ships to cover the rest', () => {
        let s = established(createGame({ seed: 11, homeId: 'na' }));
        const p = getPlayer(s);
        // A second region with demand but no factory of its own.
        p.markets.na.lines = 24;
        p.markets.na.forecast = 60_000;
        p.cash = 80_000_000;
        Object.assign(p.markets.eu, { present: true, awareness: 0.5, reach: 0.5, enteredMonth: 0, price: 480 });
        expect(p.markets.eu.capacity).toBe(0);
        expect(p.markets.eu.transfer).toBe(true);

        s = tick(tick(s).state).state;
        let q = getPlayer(s);
        const eu = q.markets.eu;
        expect(eu.produced).toBe(0);
        expect(eu.shipped).toBeGreaterThan(0);
        expect(eu.units).toBe(eu.shipped);
        expect(q.last.shipping).toBe(eu.shipped * RULES.supply.shippingCostPerUnit);
        // The company totals are the sum of the regions.
        expect(q.capacity).toBe(60_000);
        expect(q.inventory).toBe(q.markets.na.inventory + eu.inventory);
        // Each month's supply and demand is kept per region for the region chart.
        expect(s.history.at(-1)!.regions.eu).toMatchObject({
            demand: Math.floor(eu.demand),
            local: 0,
            shipped: eu.shipped,
            capacity: 0
        });

        // With shipping switched off, a region without a factory sells nothing.
        expect(applyCommand(s, { type: 'setTransfer', countryId: 'na', on: false }).ok).toBe(false);
        const off = applyCommand(s, { type: 'setTransfer', countryId: 'eu', on: false });
        expect(off.error).toBeUndefined();
        s = off.state;
        s = tick(s).state;
        q = getPlayer(s);
        expect(q.markets.eu.units).toBe(0);
        expect(q.last.shipping).toBe(0);

        // A factory is built in one region and makes phones for that region.
        q.cash = 20_000_000;
        q.funds.operations = 20_000_000;
        expect(initiativeBlocker(q, 'capacity', 'eu')).toMatch(/factories and lines/);
        expect(initiativeBlocker(q, 'factory')).toMatch(/Pick a region/);
        expect(initiativeBlocker(q, 'line', 'eu')).toMatch(/factory here first/);
        q.staff['operations@eu'] = 10;
        const build = applyCommand(s, { type: 'startInitiative', defId: 'factory', countryId: 'eu' });
        expect(build.error).toBeUndefined();
        s = build.state;
        for (let i = 0; i < 7; i++) s = tick(s).state;
        q = getPlayer(s);
        // Two lines on one shift.
        expect(q.markets.eu.capacity).toBe(2 * RULES.supply.line.unitsPerShift);
        expect(q.markets.eu.produced).toBeGreaterThan(0);
        expect(q.markets.eu.units).toBeGreaterThan(0);
        expect(q.markets.eu.shipped).toBe(0);
    });

    it('lets a line be ordered for a factory still under construction, and opens it with the factory', () => {
        let s = createGame({ seed: 5, homeId: 'na' });
        let q = getPlayer(s);
        q.cash = 50_000_000;
        const F = RULES.supply.factory;
        const before = { factories: q.markets.na.factories, lines: q.markets.na.lines };
        // Fill what is already here, so the only room left is in the factory being built.
        q.markets.na.lines = before.factories * F.maxLines;
        const full = q.markets.na.lines;
        if (before.factories) expect(initiativeBlocker(q, 'line', 'na')).toMatch(/build another/);
        s = applyCommand(s, { type: 'startInitiative', defId: 'factory', countryId: 'na' }).state;
        expect(initiativeBlocker(getPlayer(s), 'line', 'na')).toBeNull();
        const line = applyCommand(s, { type: 'startInitiative', defId: 'line', countryId: 'na' });
        expect(line.error).toBeUndefined();
        s = line.state;
        // The line is quicker to build than the factory: it waits rather than opening with nowhere to go.
        for (let i = 0; i < 4; i++) s = tick(s).state;
        q = getPlayer(s);
        expect(q.markets.na.factories).toBe(before.factories);
        expect(q.markets.na.lines).toBe(full);
        expect(q.active.some((x) => x.defId === 'line')).toBe(true);
        for (let i = 0; i < 4; i++) s = tick(s).state;
        q = getPlayer(s);
        expect(q.markets.na.factories).toBe(before.factories + 1);
        expect(q.markets.na.lines).toBe(full + F.includedLines + 1);
        expect(q.active.some((x) => x.defId === 'line')).toBe(false);
    });
});

describe('the year-end close', () => {
    it('closes the books some months after the year ends, sooner with a CFO and an ERP system', () => {
        let s = newCompany({ seed: 21, homeId: 'na' });
        const C = RULES.close;
        getPlayer(s).officers = {};
        expect(closeLag(getPlayer(s))).toBe(C.baseMonths);
        for (let i = 0; i < 12; i++) s = tick(s).state;
        getPlayer(s).officers = {};
        expect(s.books).toEqual({ year: 1, due: 12 + closeLag(getPlayer(s)) });
        expect(s.closed).toBeUndefined();
        const due = s.books!.due;
        while (s.month < due) {
            getPlayer(s).officers = {};
            s = tick(s).state;
        }
        expect(s.closed).toMatchObject({ year: 1, month: due });
        expect(s.log.some((e) => e.title === 'Books closed for year 0' && e.go?.panel === 'report')).toBe(true);
        // An ERP system takes a month off the next close.
        const q = getPlayer(s);
        q.officers = {};
        const before = closeLag(q);
        q.completed.audit = 1;
        expect(closeLag(q)).toBe(Math.max(C.minMonths, before - C.erp));
        expect(C.baseMonths).toBe(6);
    });

    it('leaves a decision waiting when asked to, and settles it with the cautious option after a while', () => {
        let s = newCompany({ seed: 22, homeId: 'na' });
        for (let i = 0; i < 5; i++) s = tick(s).state;
        const ask = (): GameState => {
            const c = structuredClone(s);
            c.pending = {
                id: 'tradeshow',
                title: 'A test decision',
                text: '',
                amount: 0,
                since: c.month,
                options: [
                    { label: 'Yes', desc: '' },
                    { label: 'No', desc: '' }
                ]
            };
            return c;
        };
        // Without deferral it is settled at the next month, as before.
        expect(tick(ask()).state.pending?.title).not.toBe('A test decision');
        let d = ask();
        for (let i = 0; i < RULES.close.decisionMonths - 1; i++) {
            d = tick(d, [], { defer: true }).state;
            expect(d.pending?.title).toBe('A test decision');
        }
        d = tick(d, [], { defer: true }).state;
        expect(d.pending?.title).not.toBe('A test decision');
        expect(d.log.some((e) => e.title === 'Decided for you: A test decision')).toBe(true);
    });
});

describe('why demand moves', () => {
    it('records each driver of demand, and puts a number on what a change was worth', () => {
        let s = established(createGame({ seed: 5, homeId: 'na' }));
        getPlayer(s).cash = 30_000_000;
        getPlayer(s).staff['growth@na'] = 100;
        s = tick(s).state;
        const d = s.history.at(-1)!.regions.na.drivers!;
        // The recorded drivers reproduce the demand the engine allocated.
        expect(Math.round(demandFrom(d))).toBe(getPlayer(s).markets.na.demand);
        expect(d.awareness).toBeGreaterThan(0);
        expect(d.rivalOffers.every((r) => r.price > 0)).toBe(true);
        // A dearer phone pulls less; a rival pulling harder takes buyers away.
        expect(demandFrom({ ...d, priceFactor: d.priceFactor * 0.7 })).toBeLessThan(demandFrom(d));
        expect(demandFrom({ ...d, rivals: d.rivals + 0.5 })).toBeLessThan(demandFrom(d));
        expect(demandFrom({ ...d, appeal: d.appeal * 1.1 })).toBeGreaterThan(demandFrom(d));
    });
});

describe('factories, shifts and productivity', () => {
    it('capacity is lines × shifts × output per line', () => {
        let s = established(createGame({ seed: 4, homeId: 'na' }));
        let p = getPlayer(s);
        const F = RULES.supply;
        // Day one: one factory, two lines, two shifts.
        expect(p.markets.na).toMatchObject({ factories: 1, lines: 2, shifts: 2 });
        expect(p.capacity).toBe(2 * 2 * F.line.unitsPerShift);
        expect(factoryWorkers(p, 'na')).toBe(2 * 2 * F.shifts.workersPerLine);
        const twoShifts = 20 * (F.shifts.wagePerWorker[0] + F.shifts.wagePerWorker[1]);
        expect(shiftWages(p, 'na')).toBe(twoShifts);
        // Shift workers are Operations people on the Operations payroll.
        expect(headcount(p)).toBe(50 + 40);
        expect(payroll(p, 'operations')).toBe(10 * RULES.staff.skills[0].salaryPerMonth + twoShifts);

        // A third shift is quick capacity: recruiting now, a dearer wage every month.
        p.cash = 30_000_000;
        p.funds.operations = 30_000_000;
        const fund = p.funds.operations;
        s = applyCommand(s, { type: 'setShifts', countryId: 'na', shifts: 3 }).state;
        p = getPlayer(s);
        expect(fund - p.funds.operations).toBe(20 * F.shifts.hireCostPerWorker);
        expect(p.markets.na.capacity).toBe(2 * 3 * F.line.unitsPerShift);
        expect(shiftWages(p, 'na')).toBe(twoShifts + 20 * F.shifts.wagePerWorker[2]);
        expect(applyCommand(s, { type: 'setShifts', countryId: 'na', shifts: 4 }).ok).toBe(false);

        // Dropping one pays severance and the board notices.
        const cash = p.cash;
        const back = applyCommand(s, { type: 'setShifts', countryId: 'na', shifts: 2 }).state;
        expect(cash - getPlayer(back).cash).toBe(20 * F.shifts.wagePerWorker[2] * F.shifts.severanceMonths);
        expect(back.board.sentiment).toBeLessThan(s.board.sentiment);

        // Lines: a factory holds a limited number, then another factory is needed, at a higher price.
        p.markets.na.lines = F.factory.maxLines;
        expect(initiativeBlocker(p, 'line', 'na')).toMatch(/full/);
        expect(initiativeCost(p, 'factory', 'na')).toBe(F.factory.cost * (1 + F.factory.costGrowthPerFactory));
        p.markets.na.lines = 2;
        expect(initiativeCost(p, 'line', 'na')).toBe(F.line.cost);

        // Productivity: Automation raises output per line and trims the workers a shift needs;
        // a more skilled Operations team adds a little more.
        const before = lineOutput(p, 'na');
        p.completed['automation@na'] = 2;
        expect(lineOutput(p, 'na')).toBe(Math.round(before * (1 + 2 * F.automationOutputPerLevel)));
        expect(factoryWorkers(p, 'na')).toBe(Math.ceil(20 * (1 - 2 * F.automationWorkersPerLevel)) * 3);
        p.skill['operations@na'] = 2;
        expect(lineOutput(p, 'na')).toBe(Math.round(before * (1 + 2 * F.automationOutputPerLevel + F.skillOutput[2])));
    });
});

describe('chief officers', () => {
    const start = () => {
        let s = newCompany({ seed: 11, homeId: 'na' });
        s = applyCommand(s, {
            type: 'setBudgets',
            shares: { growth: 0.3, product: 0.1, operations: 0.12, legal: 0.04, governance: 0.01 }
        }).state;
        return s;
    };

    it('a department is closed until its chief is hired from a shortlist of three', () => {
        let s = start();
        let p = getPlayer(s);
        expect(p.officers).toEqual({});
        for (const dept of ['growth', 'product', 'operations', 'governance'] as const) {
            const list = p.candidates[dept]!;
            expect(list.map((c) => c.tier)).toEqual([0, 1, 2]);
            expect(new Set(list.map((c) => c.trait)).size).toBe(3);
        }
        expect(initiativeBlocker(p, 'online_ads', 'na')).toMatch(/No CMO: hire one to run Marketing/);
        expect(applyCommand(s, { type: 'hire', team: 'growth@na' }).error).toMatch(/No CMO/);
        // Settings are decisions, not projects: they stay open.
        expect(applyCommand(s, { type: 'setShifts', countryId: 'na', shifts: 2 }).ok).toBe(true);

        const pick = p.candidates.growth![2];
        const fee = signingFee(p, pick);
        const fund = p.funds.growth;
        s = applyCommand(s, { type: 'hireOfficer', dept: 'growth', index: 2 }).state;
        p = getPlayer(s);
        expect(p.officers.growth).toMatchObject({ name: pick.name, trait: pick.trait, pay: 'market', onboarding: 0 });
        expect(fund - p.funds.growth).toBe(fee);
        expect(p.candidates.growth).toBeUndefined();
        expect(applyCommand(s, { type: 'hireOfficer', dept: 'growth', index: 0 }).ok).toBe(false);
        expect(applyCommand(s, { type: 'hire', team: 'growth@na' }).ok).toBe(true);
        // With nobody on the team yet, the new chief can run one project alone.
        expect(initiativeBlocker(p, 'online_ads', 'na')).toBeNull();
        // The salary is part of the department's payroll.
        expect(payroll(p, 'growth')).toBe(officerSalary(p, 'growth'));
        expect(officerSalary(p, 'growth')).toBeGreaterThan(RULES.officers.basePayPerMonth);
    });

    it('a trait changes how the department performs, once the officer has settled in', () => {
        const s = createGame({ seed: 11, homeId: 'na' });
        const p = getPlayer(s);
        const plain = awarenessRate(p, 'na');
        Object.assign(p.officers.growth!, { trait: 'brand', strength: 0.1 });
        expect(boost(p, 'brand')).toBe(0.1);
        expect(awarenessRate(p, 'na')).toBeCloseTo(plain * 1.1);
        p.officers.growth!.onboarding = 2;
        expect(boost(p, 'brand')).toBe(0);
        // Rivals have no officers.
        expect(boost(s.companies[1], 'brand')).toBe(0);
    });

    it('pay follows the size of the company, and loyalty follows pay and results', () => {
        let s = createGame({ seed: 11, homeId: 'na' });
        let p = getPlayer(s);
        p.officers.growth!.rate = 1;
        p.officers.growth!.pay = 'market';
        p.officers.growth!.loyalty = 60;
        const small = officerSalary(p, 'growth');
        p.last.revenue = RULES.officers.payDoublesAtAnnualRevenue / 12;
        expect(marketRate(p)).toBeCloseTo(2 * RULES.officers.basePayPerMonth);
        expect(officerSalary(p, 'growth')).toBe(2 * small);
        // A pay cut is felt at once.
        s = applyCommand(s, { type: 'setOfficerPay', dept: 'growth', pay: 'below' }).state;
        p = getPlayer(s);
        expect(p.officers.growth!.loyalty).toBe(60 + RULES.officers.loyalty.payCut);
        expect(officerSalary(p, 'growth')).toBe(Math.round((2 * small * 0.8) / 500) * 500);
        // Lay-offs in the department unsettle its chief.
        p.staff['growth@na'] = 10;
        s = applyCommand(s, { type: 'layOff', team: 'growth@na' }).state;
        expect(getPlayer(s).officers.growth!.loyalty).toBe(50 + RULES.officers.loyalty.layoff);
        expect(loyaltyMood(80).name).toBe('Committed');
        expect(loyaltyMood(20).name).toBe('Looking around');
    });

    it('a restless officer gets an outside offer; letting them go hands a rival a boost', () => {
        const E = RULES.officers.events;
        let s = createGame({ seed: 3, homeId: 'na' });
        let p = getPlayer(s);
        s.month = 24;
        Object.assign(p.officers.operations!, { rate: 1, pay: 'market', loyalty: 20 });
        const events: never[] = [];
        for (let n = 0; n < 200 && !s.pending; n++) updateOfficers(s, p, events);
        expect(s.pending).toMatchObject({ id: 'officer_offer', dept: 'operations' });
        expect(s.pending!.options).toHaveLength(3);
        expect(counterChance(20)).toBeCloseTo(20 / 60);
        // No second officer event for a year.
        const waiting = structuredClone(s);
        waiting.pending = null;
        for (let n = 0; n < 50; n++) updateOfficers(waiting, getPlayer(waiting), []);
        expect(waiting.pending).toBeNull();

        // Matching the offer keeps them, on higher pay.
        const kept = applyCommand(s, { type: 'resolveDecision', option: 0 }).state;
        expect(getPlayer(kept).officers.operations).toMatchObject({ pay: 'above' });
        expect(getPlayer(kept).officers.operations!.loyalty).toBeGreaterThanOrEqual(20 + E.matchLoyalty - 5);

        // Letting them go empties the seat, opens a new shortlist and helps a rival for a while.
        const sentiment = s.board.sentiment;
        s = applyCommand(s, { type: 'resolveDecision', option: 2 }).state;
        p = getPlayer(s);
        expect(p.officers.operations).toBeUndefined();
        expect(p.candidates.operations).toHaveLength(3);
        expect(s.board.sentiment).toBe(sentiment - RULES.officers.departure.boardPenalty);
        expect(s.companies.filter((c) => c.poached?.dept === 'operations')).toHaveLength(1);
        expect(initiativeBlocker(p, 'factory', 'na')).toMatch(/No COO/);
        // A replacement needs time to settle in.
        p.funds.operations = 1_000_000;
        s = applyCommand(s, { type: 'hireOfficer', dept: 'operations', index: 1 }).state;
        expect(getPlayer(s).officers.operations!.onboarding).toBe(RULES.officers.onboardingMonths);
    });

    it('after a good run an officer asks for a raise: agree, pay a bonus, or refuse', () => {
        const E = RULES.officers.events;
        const s = createGame({ seed: 5, homeId: 'na' });
        const p = getPlayer(s);
        s.month = 30;
        p.profitStreak = 12;
        p.last.profit = 100_000;
        for (const d of ['growth', 'product', 'operations', 'governance'] as const)
            Object.assign(p.officers[d]!, { rate: 1, pay: 'market', loyalty: 60 });
        for (let n = 0; n < 200 && !s.pending; n++) {
            updateOfficers(s, p, []);
            for (const d of ['growth', 'product', 'operations', 'governance'] as const) p.officers[d]!.loyalty = 60;
        }
        expect(s.pending).toMatchObject({ id: 'officer_raise' });
        const dept = s.pending!.dept!;
        const agreed = getPlayer(applyCommand(s, { type: 'resolveDecision', option: 0 }).state);
        expect(agreed.officers[dept]).toMatchObject({ pay: 'above', loyalty: 60 + E.raiseLoyalty });
        const bonus = getPlayer(applyCommand(s, { type: 'resolveDecision', option: 1 }).state);
        expect(p.cash - bonus.cash).toBe(officerSalary(p, dept) * E.bonusMonths);
        expect(bonus.officers[dept]).toMatchObject({ pay: 'market', loyalty: 60 + E.bonusLoyalty });
        const refused = getPlayer(applyCommand(s, { type: 'resolveDecision', option: 2 }).state);
        expect(refused.officers[dept]!.loyalty).toBe(60 + E.refuseLoyalty);
    });

    it('an officer left at rock bottom resigns', () => {
        let s = createGame({ seed: 5, homeId: 'na' });
        Object.assign(getPlayer(s).officers.product!, { rate: 1, pay: 'below', loyalty: 0 });
        for (let m = 0; m < RULES.officers.events.resignMonths; m++) s = tick(s).state;
        expect(getPlayer(s).officers.product).toBeUndefined();
        expect(s.log.some((e) => e.title === 'Your CTO has left')).toBe(true);
    });

    it('a team more skilled than a level needs builds it sooner', () => {
        const p = getPlayer(newCompany({ seed: 5, homeId: 'na' }));
        const planned = actionPlan(p, 'design');
        p.skill[teamFor(p, 'design')] = planned.skill + 2;
        const quick = actionPlan(p, 'design');
        expect(quick.months).toBeCloseTo(planned.months * (1 - 2 * RULES.staff.skillSpeed));
        // Rivals always take the planned time.
        p.isPlayer = false;
        expect(actionPlan(p, 'design').months).toBe(planned.months);
    });

    it('a factory plans for demand carried on by its trend, within the cap', () => {
        // Rising: last month's growth again, but no more than a quarter over demand.
        expect(planFor(1000, 900)).toBe(1100);
        expect(planFor(1500, 1000)).toBe(1875);
        // Falling the same way; steady or new, just the demand.
        expect(planFor(1000, 1100)).toBe(900);
        expect(planFor(1000, 2000)).toBe(750);
        expect(planFor(1000, undefined)).toBe(1000);
    });
});

describe('CEO lessons', () => {
    it('studies one lesson at a time, then opens an action with a wait', async () => {
        const { act, lessonStatus, study } = await import('../engine/ceo');
        let s = createGame({ seed: 5, homeId: 'na' });
        const p = () => s.companies.find((c) => c.isPlayer)!;
        const cash = p().cash;
        expect(study(s, p(), 'executive')).toBeNull();
        expect(p().cash).toBeLessThan(cash);
        expect(study(s, p(), 'speaking')).toMatch(/One lesson/);
        expect(act(s, p(), 'executive')).toMatch(/first/);
        for (let i = 0; i < 6; i++) s = tick(s).state;
        expect(lessonStatus(s, p(), 'executive').learned).toBe(true);
        const before = s.board.sentiment;
        expect(act(s, p(), 'executive')).toBeNull();
        expect(s.board.sentiment).toBeGreaterThan(before);
        expect(act(s, p(), 'executive')).toMatch(/Not again/);
    });
});

describe('opening a market across teams', () => {
    it('needs an ERP system and borrows people from Operations and Legal until it opens', async () => {
        const { freePeople, onLoan } = await import('../engine/staff');
        let s = createGame({ seed: 9, homeId: 'na' });
        const p = getPlayer(s);
        p.completed['compliance@na'] = 1;
        p.cash = 20e6;
        p.funds.growth = 10e6;
        p.staff['growth@na'] = 30;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/ERP system/);
        p.completed.audit = 1;
        p.staff['operations@na'] = 0;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/free people on your home Operations team/);
        p.staff['operations@na'] = 30;
        p.staff['governance@na'] = 30;
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        const before = freePeople(p, 'operations@na');
        s = applyCommand(s, { type: 'startInitiative', defId: 'entry', countryId: 'eu' }).state;
        expect(onLoan(getPlayer(s), 'operations@na')).toBe(3);
        expect(onLoan(getPlayer(s), 'governance@na')).toBe(2);
        expect(onLoan(getPlayer(s), 'growth@na')).toBe(10);
        expect(freePeople(getPlayer(s), 'operations@na')).toBe(before - 3);
        while (getPlayer(s).active.some((a) => a.defId === 'entry')) s = tick(s).state;
        expect(getPlayer(s).markets.eu.present).toBe(true);
        expect(onLoan(getPlayer(s), 'operations@na')).toBe(0);
    });
});

describe('compliance by distance', () => {
    it('asks for level 1 next door to home and level 2 further away', async () => {
        const { entryComplianceNeed } = await import('../engine/tracks');
        const na = getPlayer(createGame({ seed: 2, homeId: 'na' }));
        expect(entryComplianceNeed(na, 'eu')).toBe(1);
        expect(entryComplianceNeed(na, 'sa')).toBe(1);
        expect(entryComplianceNeed(na, 'as')).toBe(2);
        expect(entryComplianceNeed(na, 'af')).toBe(2);
        const as = getPlayer(createGame({ seed: 2, homeId: 'as' }));
        expect(entryComplianceNeed(as, 'af')).toBe(1);
        expect(entryComplianceNeed(as, 'na')).toBe(2);
    });
});

describe('consulting firms as a limited resource', () => {
    it('works on one action at a time, rests after a job, and discounts a pitch', async () => {
        const { firmBusy, firmOffer, hireFirm } = await import('../engine/initiatives');
        let s = createGame({ seed: 4, homeId: 'na' });
        const p = getPlayer(s);
        p.cash = 50e6;
        p.funds.growth = 20e6;
        p.staff['growth@na'] = 4;
        const job = (uid: number, defId: 'online_ads' | 'retail') => ({
            uid,
            defId,
            countryId: 'na',
            work: 40,
            total: 40,
            people: 5,
            cost: 400_000
        });
        p.active.push(job(801, 'online_ads'), job(802, 'retail'));
        const full = firmOffer(p, p.active[1])!.fee;
        p.active[1].pitch = { discount: 0.3, left: 3 };
        expect(firmOffer(p, p.active[1])!.fee).toBeLessThan(full);
        expect(hireFirm(p, 801)).toBeNull();
        // The same firm serves both: it cannot take the second while it is on the first.
        expect(firmBusy(p, p.active[1])).toMatch(/busy on Online ads/);
        expect(hireFirm(p, 802)).toMatch(/busy/);
        while (getPlayer(s).active.some((a) => a.uid === 801)) s = tick(s).state;
        const q = getPlayer(s);
        expect(
            firmBusy(
                q,
                q.active.find((a) => a.uid === 802)!
            )
        ).toMatch(/between jobs: back in 6 mo/);
    });
});

describe('the Finance team', () => {
    it('builds and keeps Audit, is paid from the Finance fund, and takes its people over in an old save', async () => {
        const { financeTeam, openFinanceTeam, supportNeed, teamSeat } = await import('../engine/staff');
        const s = createGame({ seed: 8, homeId: 'na' });
        const p = getPlayer(s);
        const key = financeTeam(p);
        expect(key).toBe('finance@na');
        expect(teamFor(p, 'audit')).toBe(key);
        expect(teamFor(p, 'legal')).toBe('governance@na');
        expect(teamSeat(key)).toBe('governance');
        // An old save: Audit held, its people still counted in the home Legal team.
        p.completed.audit = 2;
        delete p.staff[key];
        p.staff['governance@na'] = 30;
        const need = supportNeed(p, key);
        expect(need).toBeGreaterThan(0);
        openFinanceTeam(p);
        expect(p.staff[key]).toBe(need);
        expect(p.staff['governance@na']).toBe(30 - need);
    });
});

describe('memos from the officers', () => {
    const setup = () => {
        const s = createGame({ seed: 5, homeId: 'na' });
        const p = getPlayer(s);
        s.month = 20;
        p.product.ageMonths = 20;
        // Only the CTO is in the room.
        p.officers = { product: { name: 'Ada Reyes', onboarding: 0 } as never };
        return { s, p };
    };

    it('puts a recommendation in the news, signed and linked to the screen that deals with it', () => {
        const { s, p } = setup();
        const events: GameEvent[] = [];
        writeMemos(s, p, events);
        expect(events).toHaveLength(1);
        expect(events[0].cat).toBe('memo');
        expect(events[0].from).toBe('Ada Reyes, Chief Technology Officer');
        expect(events[0].go?.panel).toBe('product');
    });

    it('leaves a gap between memos and does not repeat a subject within the year', () => {
        const { s, p } = setup();
        const events: GameEvent[] = [];
        for (let i = 0; i < 12; i++, s.month++) writeMemos(s, p, events);
        const titles = events.map((e) => e.title);
        expect(new Set(titles).size).toBe(titles.length);
        expect(events.length).toBeLessThanOrEqual(3);
    });

    it('has the CFO ask for cost cuts when the share price is behind and margins are thin', () => {
        const { s, p } = setup();
        p.officers = { governance: { name: 'Sam Ortiz', onboarding: 0 } as never };
        p.completed.audit = 1;
        s.month = 40;
        s.stock.price = 0.01;
        for (let i = 0; i < 12; i++) s.history.push({ ...s.history[0], revenue: 1_000_000, profit: 50_000 } as never);
        const events: GameEvent[] = [];
        writeMemos(s, p, events);
        expect(events[0]?.title).toBe('We need to cut costs to lift the share price');
        expect(events[0].text).toMatch(/EPS/);
        expect(events[0].text).toMatch(/every \$1M a year/);
    });

    it('clears memos away after a year and keeps the news', () => {
        let s = createGame({ seed: 5, homeId: 'na' });
        s.log.push(
            { month: 0, kind: 'info', cat: 'memo', title: 'An old memo', text: '' },
            { month: 0, kind: 'info', cat: 'external', title: 'Old news', text: '' }
        );
        for (let i = 0; i < RULES.memo.expireMonths; i++) s = tick(s).state;
        expect(s.log.some((e) => e.title === 'An old memo')).toBe(true);
        s = tick(s).state;
        expect(s.log.some((e) => e.title === 'An old memo')).toBe(false);
        expect(s.log.some((e) => e.title === 'Old news')).toBe(true);
    });

    it("clears a fiscal year's memos when its books close", () => {
        let s = createGame({ seed: 5, homeId: 'na' });
        for (let i = 0; i < 10; i++) s = tick(s).state;
        s.log.push({ month: 10, kind: 'info', cat: 'memo', title: 'A memo from year 0', text: '' });
        while (!s.closed) {
            expect(s.log.some((e) => e.title === 'A memo from year 0')).toBe(true);
            s = tick(s).state;
        }
        expect(s.log.some((e) => e.title === 'A memo from year 0')).toBe(false);
        // The memo announcing the close is written after the year ended, so it stays.
        expect(s.log.some((e) => e.title === 'Books closed for year 0')).toBe(true);
    });

    it('reports on rivals with the figures attached, and again a year later while still behind', () => {
        let s = createGame({ seed: 9, homeId: 'na' });
        for (let i = 0; i < RULES.memo.quietMonths + 1; i++) s = tick(s).state;
        const p = getPlayer(s);
        const rival = s.companies.find((c) => !c.isPlayer)!;
        // A rival sells more than we do at home, with a phone buyers like better.
        rival.markets.na.present = true;
        rival.markets.na.share = 0.3;
        p.markets.na.share = 0.1;
        rival.product.baseAppeal = p.product.baseAppeal + 30;
        const seats = p.officers;
        const write = (seat: 'growth' | 'product') => {
            p.officers = { [seat]: { ...seats[seat]!, onboarding: 0 } };
            p.memos = {};
            // Everything else the officer might raise has been raised already this year.
            const events: GameEvent[] = [];
            for (let n = 0; n < 12 && !events.some((e) => e.rows); n++) {
                writeMemos(s, p, events);
                p.memos!.any = p.memos![`by:${seat}`] = -99;
            }
            return events.find((e) => e.rows)!;
        };
        const share = write('growth');
        expect(share.title).toBe('Competitor Analysis');
        expect(share.text).toMatch(/larger share than we do in North America/);
        expect(share.rows![0]).toMatchObject({ name: 'North America' });
        expect(share.rows![0].value).toMatch(new RegExp(`You 10% · ${rival.name} 30%`));
        const phone = write('product');
        expect(phone.title).toBe('Competitor Analysis');
        expect(phone.rows!.find((r) => r.me)!.name).toBe('You');
        expect(phone.rows![0].name).toBe(rival.name);
        // Not again within the year; again once a year has gone by.
        p.officers = { product: { ...seats.product!, onboarding: 0 } };
        const again: GameEvent[] = [];
        p.memos!.any = p.memos!['by:product'] = -99;
        writeMemos(s, p, again);
        expect(again.some((e) => e.title === phone.title)).toBe(false);
        s.month += RULES.memo.repeat;
        p.memos!.any = p.memos!['by:product'] = -99;
        for (const k of Object.keys(p.memos!)) if (k !== 'rivals-phone') p.memos![k] = s.month;
        p.memos!.any = p.memos!['by:product'] = -99;
        writeMemos(s, p, again);
        expect(again.some((e) => e.title === phone.title)).toBe(true);
    });

    it('hears nothing from an empty seat or an officer still settling in', () => {
        const { s, p } = setup();
        p.officers.product!.onboarding = 2;
        const events: GameEvent[] = [];
        writeMemos(s, p, events);
        expect(events).toHaveLength(0);
    });
});

describe('where a lawsuit is filed', () => {
    it('names a region the company sells in, without making it that region’s case', () => {
        let s = createGame({ seed: 3, homeId: 'na' });
        let suit;
        for (let i = 0; i < 60 && !suit; i++) {
            getPlayer(s).scrutiny.lawsuits = 100;
            s = tick(s).state;
            suit = getPlayer(s).claims?.find((c) => c.kind === 'lawsuits');
        }
        expect(suit).toBeDefined();
        expect(suit!.venue).toBe('na');
        expect(suit!.title).toMatch(/ in North America$/);
        expect(suit!.countryId).toBeUndefined();
    });
});
