import { periodReport } from '../engine/periods';
import { boardFactors, MOODS, moodIndex } from '../engine/board';
import { headcount, payroll, projectEta, skillOf, totalPayroll } from '../engine/staff';
import { lvl, lvlAvg, lvlIn } from '../engine/tracks';
import { idleCash, ipoChecks } from '../engine/stock';
import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../data/countries';
import { initiativeBlocker, initiativeCost, initiativeDuration } from '../engine/initiatives';
import { awarenessCeiling, marketingCost, reachPlateau } from '../engine/market';
import { getPlayer, globalShare, objectives } from '../engine/scoring';
import { fightOdds, resolveCase, scrutinyPressure } from '../engine/scrutiny';
import { applyCommand, createGame, tick } from '../engine/simulation';
import ACTIONS from '../rules/actions.json';
import { RULES } from '../industries/consumer-electronics';
import { botTurn, runBot } from './bot';

describe('simulation', () => {
    it('replays deterministically from the same seed', () => {
        expect(runBot(42)).toEqual(runBot(42));
        expect(runBot(42).history).not.toEqual(runBot(43).history);
    });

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
        const s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        expect(initiativeBlocker(p, 'entry', 'as')).toMatch(/Compliance level 2/);
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Compliance level 1/);
        expect(initiativeBlocker(p, 'entry', 'na')).toMatch(/Already operating/);
        p.completed['compliance@na'] = 1;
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
        let s = createGame({ seed: 12, homeId: 'na' });
        const shares = { growth: 0.3, product: 0.05, operations: 0.1, governance: 0.03 };
        s = applyCommand(s, { type: 'setBudgets', shares }).state;
        expect(s.budgetDue).toBe(false);
        expect(getPlayer(s).funds.product).toBe(RULES.budgetSeed * 0.05);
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
        let s = createGame({ seed: 5, homeId: 'na' });
        s = applyCommand(s, { type: 'loan', amount: 3_000_000 }).state;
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
        const s = createGame({ seed: 8, homeId: 'na' });
        const p = getPlayer(s);
        // One market, no debt: a little pressure from law firms and auditors, none from regulators yet.
        expect(scrutinyPressure(s, p, 'lawsuits')).toBe(RULES.scrutiny.perMarket);
        expect(scrutinyPressure(s, p, 'auditors')).toBe(RULES.scrutiny.perMarket);
        p.debt = 3_000_000;
        const exposed = scrutinyPressure(s, p, 'auditors');
        expect(exposed).toBeGreaterThan(RULES.scrutiny.perMarket);
        p.completed['audit@na'] = 2;
        expect(scrutinyPressure(s, p, 'auditors')).toBe(Math.round(exposed * 0.5));

        // Meters drift toward their pressure month by month.
        p.scrutiny.auditors = 80;
        const next = getPlayer(tick(s).state);
        expect(next.scrutiny.auditors).toBeLessThan(80);
        expect(next.scrutiny.auditors).toBeGreaterThan(scrutinyPressure(s, p, 'auditors'));

        // Regulators at 60+ freeze new market entries.
        p.completed['compliance@na'] = 1;
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        p.scrutiny.regulators = 65;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Regulators/);
    });

    it('warns about long-ignored problems, once each and at most three times a game', () => {
        let s = createGame({ seed: 2, homeId: 'na' });
        const seen: string[] = [];
        // A passive CEO: sold out from day one, an ageing phone, and eventually losses.
        for (let i = 0; i < 119 && s.status === 'playing'; i++) {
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
        expect(seen.length).toBeLessThanOrEqual(RULES.advisor.maxWarnings);
        expect(applyCommand(s, { type: 'dismissWarning' }).ok).toBe(false);
    });

    it('ends every game with a win or a loss inside ten years', () => {
        for (const seed of [1, 2, 3]) {
            const s = runBot(seed);
            expect(s.status).not.toBe('playing');
            expect(s.month).toBeLessThanOrEqual(RULES.totalMonths);
        }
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
            shares: [i / 100]
        }));
        const year = periodReport(history, 12, 0);
        expect(year.label).toBe('FY2031');
        expect(year.previousLabel).toBe('FY2030');
        expect(year.current.revenue).toBe(1200);
        expect(year.current.grossMargin).toBe(480);
        expect(year.current.profit).toBe(240);
        expect(year.previous!.profit).toBe(120);
        expect(year.current.cashChange).toBe(12);
        const quarter = periodReport(history, 3, 0);
        expect(quarter.label).toBe('Q4 2031');
        expect(quarter.current.units).toBe(15);
        expect(quarter.current.shareEnd).toBeCloseTo(0.23);
        const early = periodReport(history.slice(0, 2), 3, 0);
        expect(early.complete).toBe(false);
        expect(early.current.months).toBe(2);
        expect(early.previous).toBeNull();
    });
});

describe('scrutiny cases', () => {
    it('settling pays the amount; contesting either costs nothing or costs more', () => {
        const state = createGame({ seed: 5, homeId: 'na' });
        const settle = structuredClone(state);
        const a = getPlayer(settle);
        resolveCase(settle, a, 'lawsuits', 500_000, true);
        expect(getPlayer(state).cash - a.cash).toBe(500_000);

        const outcomes = new Set<number>();
        for (let seed = 1; seed <= 30; seed++) {
            const s = createGame({ seed, homeId: 'na' });
            const p = getPlayer(s);
            p.scrutiny.lawsuits = 50;
            const cash = p.cash;
            resolveCase(s, p, 'lawsuits', 500_000, false);
            outcomes.add(cash - p.cash);
            expect(p.scrutiny.lawsuits).toBe(cash === p.cash ? 40 : 60);
        }
        expect([...outcomes].sort((x, y) => x - y)).toEqual([0, 1_100_000]);
        expect(fightOdds(getPlayer(state), 'lawsuits')).toBeCloseTo(0.4);
    });
});

describe('board sentiment', () => {
    it('sours under sustained losses and fires the CEO after six furious months', () => {
        let s = createGame({ seed: 9, homeId: 'na' });
        expect(MOODS[moodIndex(s.board.sentiment)].name).toBe('Happy');
        // A CEO with nothing to sell loses money every month.
        const p = getPlayer(s);
        p.markets.na.capacity = 0;
        p.markets.na.inventory = 0;
        // Enough in the bank that the board acts before the money runs out.
        p.cash = 60_000_000;
        let furiousAt = 0;
        while (s.status === 'playing' && s.month < 119) {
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
        while (s.status === 'playing') {
            s = tick(botTurn(s)).state;
            low = Math.min(low, s.board.sentiment);
        }
        expect(s.status).toBe('won');
        expect(low).toBeGreaterThan(RULES.board.bands[0]);
    });
});

describe('stock, IPO and dividends', () => {
    it('cannot list before the company qualifies, and cannot win while private', () => {
        const s = createGame({ seed: 3, homeId: 'na' });
        const r = applyCommand(s, { type: 'launchIpo' });
        expect(r.ok).toBe(false);
        expect(r.error).toContain('Not ready to list');
        s.stock.price = 500;
        s.stock.above = 12;
        expect(tick(s).state.status).toBe('playing');
    });

    it('lists once every condition is met, raising cash for new shares', () => {
        let s = createGame({ seed: 3, homeId: 'na' });
        const p = getPlayer(s);
        s.stock.price = 30;
        p.profitStreak = 6;
        p.markets.eu.present = true;
        // Audit must be at level 3 in every region the company sells in.
        p.completed['audit@na'] = 3;
        expect(ipoChecks(s, p).every((c) => c.met)).toBe(false);
        p.completed['audit@eu'] = 3;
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

    it('the scripted CEO lists and then wins on the share price', () => {
        const s = runBot(2);
        expect(s.status).toBe('won');
        expect(s.stock.ipoMonth).not.toBeNull();
        expect(s.stock.price).toBeGreaterThanOrEqual(RULES.stock.target);
    });
});

describe('headcount and payroll', () => {
    it('a higher level needs a more skilled team, which costs training now and salary for good', () => {
        let s = createGame({ seed: 6, homeId: 'na' });
        let p = getPlayer(s);
        const [entry, seasoned] = RULES.staff.skills;
        // One company-wide team (Product) and three in the home region, all Entry Level.
        expect(headcount(p)).toBe(4 * RULES.staff.start);
        expect(totalPayroll(p)).toBe(40 * entry.salaryPerMonth);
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
        expect(tick(s).state.companies[0].last.payroll).toBe(30 * entry.salaryPerMonth + 10 * seasoned.salaryPerMonth);
        const before = p.funds.growth;
        s = applyCommand(s, { type: 'hire', team: 'growth@na' }).state;
        expect(before - getPlayer(s).funds.growth).toBe(
            RULES.staff.step * (RULES.staff.hireCost + seasoned.trainingCostPerPerson)
        );
        // The crew sizes and skills come from src/rules/actions.json.
        expect(ACTIONS.design[1]).toEqual({ skill: 'Seasoned', people: 10, months: 3 });
    });

    it("layoffs cost severance at the team's salary and cannot cut below the crew its levels need", () => {
        let s = createGame({ seed: 6, homeId: 'na' });
        const p = getPlayer(s);
        p.staff['product@hq'] = 20;
        p.skill['product@hq'] = 2;
        p.completed.design = 2;
        const cash = p.cash;
        s = applyCommand(s, { type: 'layOff', team: 'product@hq' }).state;
        expect(getPlayer(s).staff['product@hq']).toBe(10);
        expect(cash - getPlayer(s).cash).toBe(
            RULES.staff.step * RULES.staff.skills[2].salaryPerMonth * RULES.staff.severanceMonths
        );
        expect(s.board.sentiment).toBeLessThan(RULES.board.start);
        const again = applyCommand(s, { type: 'layOff', team: 'product@hq' });
        expect(again.ok).toBe(false);
        expect(again.error).toMatch(/need 10 people/);
    });
});

describe('headcount and project time', () => {
    it('a project is people × months of work, shared between whatever the team is running', () => {
        let s = createGame({ seed: 6, homeId: 'na' });
        let p = getPlayer(s);
        p.cash = 20_000_000;
        p.funds.growth = 20_000_000;
        // Level 1 is planned for 10 people over 2 months; that is what a team of 10 takes.
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(2);
        // Twice the people, half the time; beyond the speed limit more people do not help.
        p.staff['growth@na'] = 20;
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(1);
        p.staff['growth@na'] = 100;
        expect(initiativeDuration(p, 'online_ads', 'na')).toBe(2 / RULES.staff.maxSpeed);

        // A team of 10 running two 10-person projects puts 5 on each: both take twice as long.
        p.staff['growth@na'] = 10;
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

        // A team can only split itself so many ways, and cannot be cut below a running crew.
        p = getPlayer(s);
        p.staff['operations@na'] = 10;
        expect(initiativeDuration(p, 'capacity', 'na')).toBe(5);
        s = applyCommand(s, { type: 'startInitiative', defId: 'capacity', countryId: 'na' }).state;
        expect(applyCommand(s, { type: 'layOff', team: 'operations@na' }).ok).toBe(false);
    });

    it('market entry is run by the home team', () => {
        const s = createGame({ seed: 6, homeId: 'na' });
        const p = getPlayer(s);
        p.completed['compliance@na'] = 1;
        p.cash = 20_000_000;
        p.staff['growth@na'] = 0;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/team of 10/);
        p.staff['growth@na'] = 20;
        expect(initiativeDuration(p, 'entry', 'eu')).toBe(3);
    });
});

describe('regional departments', () => {
    it('builds Growth, Operations and Governance region by region, and Product once', () => {
        let s = createGame({ seed: 7, homeId: 'na' });
        const p = getPlayer(s);
        p.cash = 20_000_000;
        p.funds.growth = p.funds.governance = p.funds.product = 20_000_000;
        // Regional tracks need a region you sell in; Product does not take one.
        expect(initiativeBlocker(p, 'online_ads')).toMatch(/Pick a region/);
        expect(initiativeBlocker(p, 'online_ads', 'eu')).toMatch(/Enter this market/);
        expect(initiativeBlocker(p, 'design')).toBeNull();
        expect(initiativeBlocker(p, 'emerging_ops', 'na')).toMatch(/emerging/);

        // Governance counts company-wide as the average across regions, rounded down.
        p.completed['compliance@na'] = 2;
        expect(lvl(p, 'compliance')).toBe(2);
        s = applyCommand(s, { type: 'startInitiative', defId: 'entry', countryId: 'eu' }).state;
        while (getPlayer(s).active.length) s = tick(s).state;
        const q = getPlayer(s);
        expect(q.markets.eu.present).toBe(true);
        expect(lvlIn(q, 'compliance', 'eu')).toBe(0);
        expect(lvlAvg(q, 'compliance')).toBe(1);
        expect(lvl(q, 'compliance')).toBe(1);
        // So the regulated regions are closed again until Europe catches up.
        expect(initiativeBlocker(q, 'entry', 'as')).toMatch(/Compliance level 2/);

        // The new region arrives with its own three teams, and their payroll.
        for (const d of ['growth', 'operations', 'governance']) expect(q.staff[`${d}@eu`]).toBe(RULES.staff.start);
        expect(headcount(q)).toBe(7 * RULES.staff.start);
    });
});

describe('regional supply', () => {
    it('each region sells from its own factory, and the home region ships to cover the rest', () => {
        let s = createGame({ seed: 11, homeId: 'na' });
        const p = getPlayer(s);
        // A second region with demand but no factory of its own.
        p.markets.na.capacity = 60_000;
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

        // With shipping switched off, a region without a factory sells nothing.
        expect(applyCommand(s, { type: 'setTransfer', countryId: 'na', on: false }).ok).toBe(false);
        const off = applyCommand(s, { type: 'setTransfer', countryId: 'eu', on: false });
        expect(off.error).toBeUndefined();
        s = off.state;
        s = tick(s).state;
        q = getPlayer(s);
        expect(q.markets.eu.units).toBe(0);
        expect(q.last.shipping).toBe(0);

        // A capacity expansion is bought for one region and builds that region's factory.
        q.cash = 20_000_000;
        q.funds.operations = 20_000_000;
        expect(initiativeBlocker(q, 'capacity')).toMatch(/Pick a region/);
        q.staff['operations@eu'] = 10;
        const build = applyCommand(s, { type: 'startInitiative', defId: 'capacity', countryId: 'eu' });
        expect(build.error).toBeUndefined();
        s = build.state;
        for (let i = 0; i < 6; i++) s = tick(s).state;
        q = getPlayer(s);
        expect(q.markets.eu.capacity).toBe(RULES.supply.minExpansionUnits);
        expect(q.markets.eu.produced).toBeGreaterThan(0);
        expect(q.markets.eu.units).toBeGreaterThan(0);
        expect(q.markets.eu.shipped).toBe(0);
    });
});
