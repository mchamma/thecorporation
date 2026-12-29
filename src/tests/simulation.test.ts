import { describe, expect, it } from 'vitest';
import { COUNTRIES } from '../data/countries';
import { initiativeBlocker, initiativeCost } from '../engine/initiatives';
import { awarenessCeiling, localProjectsRunning, marketingCost, reachPlateau } from '../engine/market';
import { getPlayer, globalShare, objectives } from '../engine/scoring';
import { scrutinyPressure } from '../engine/scrutiny';
import { applyCommand, createGame, tick } from '../engine/simulation';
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
        expect(initiativeBlocker(p, 'localization', 'as')).toMatch(/Enter/);
        expect(initiativeBlocker(p, 'entry', 'as')).toMatch(/Compliance level 2/);
        expect(initiativeBlocker(p, 'advertising', 'as')).toMatch(/Enter/);
        expect(initiativeBlocker(p, 'entry', 'na')).toBeTruthy();
        expect(initiativeBlocker(p, 'advertising', 'na')).toBeNull();
        const r = applyCommand(s, {
            type: 'startInitiative',
            defId: 'advertising',
            countryId: 'na'
        });
        expect(r.ok).toBe(true);
        expect(getPlayer(r.state).cash).toBeLessThan(p.cash);
        expect(
            applyCommand(r.state, {
                type: 'startInitiative',
                defId: 'advertising',
                countryId: 'na'
            }).ok
        ).toBe(false);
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

    it('caps local projects at the number of project teams', () => {
        let s = createGame({ seed: 3, homeId: 'na' });
        s = applyCommand(s, { type: 'loan', amount: 3_000_000 }).state;
        for (const id of ['eu', 'sa', 'af']) {
            const p = getPlayer(s);
            p.markets[id].present = true;
        }
        for (const id of ['na', 'eu', 'sa']) {
            expect(applyCommand(s, { type: 'startInitiative', defId: 'advertising', countryId: id }).ok).toBe(true);
            s = applyCommand(s, { type: 'startInitiative', defId: 'advertising', countryId: id }).state;
        }
        expect(localProjectsRunning(getPlayer(s))).toBe(RULES.maxLocalProjects);
        expect(initiativeBlocker(getPlayer(s), 'advertising', 'af')).toMatch(/project teams/);
        // Price is a setting, not a project: it stays adjustable when every team is busy.
        expect(applyCommand(s, { type: 'setPriceOffset', countryId: 'af', offset: 1 }).ok).toBe(true);
    });

    it('makes units cheaper to sell where there is a local distribution centre', () => {
        const s = createGame({ seed: 4, homeId: 'na' });
        const plain = tick(s).state;
        getPlayer(s).completed['warehouse@na'] = 1;
        const withCentre = tick(s).state;
        expect(getPlayer(withCentre).last.localSavings).toBeGreaterThan(0);
        expect(getPlayer(withCentre).last.cogs).toBeLessThan(getPlayer(plain).last.cogs);
        expect(getPlayer(withCentre).markets['na'].profit).toBeGreaterThan(getPlayer(plain).markets['na'].profit);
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
        expect(p.funds.product).toBe(before + p.lastFunded.product);

        // Shares can be changed at any time for free; existing funds are untouched.
        const raised = applyCommand(s, { type: 'setBudgets', shares: { ...shares, product: 0.3 } });
        expect(raised.ok).toBe(true);
        expect(getPlayer(raised.state).cash).toBe(p.cash);
        expect(getPlayer(raised.state).funds.product).toBe(p.funds.product);
        s = raised.state;
        for (let i = 0; i < 12 && initiativeBlocker(getPlayer(s), 'design'); i++) s = tick(s).state;
        const fund = getPlayer(s).funds.product;
        s = applyCommand(s, { type: 'startInitiative', defId: 'design' }).state;
        p = getPlayer(s);
        expect(p.spent.product).toBe(fund - p.funds.product);
        expect(p.spent.product).toBeGreaterThan(0);
    });

    it('grows awareness and reach on their own after entry', () => {
        let s = createGame({ seed: 9, homeId: 'na' });
        s = applyCommand(s, { type: 'startInitiative', defId: 'online_ads' }).state;
        s = applyCommand(s, { type: 'startInitiative', defId: 'mass_media' }).state;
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
        const first = initiativeCost(getPlayer(s), 'online_ads');
        expect(marketingCost(getPlayer(s))).toBe(0);
        for (let level = 1; level <= 3; level++) {
            const r = applyCommand(s, { type: 'startInitiative', defId: 'online_ads' });
            expect(r.ok).toBe(true);
            s = r.state;
            // One level at a time: the next cannot start while this one is being built.
            expect(initiativeBlocker(getPlayer(s), 'online_ads')).toMatch(/progress/);
            for (let i = 0; i < 6 && getPlayer(s).active.length; i++) s = tick(s).state;
            expect(getPlayer(s).completed.online_ads).toBe(level);
            const p = getPlayer(s);
            p.cash = 9_000_000;
            p.funds.growth = 9_000_000;
            p.marketingPaused = false;
        }
        const p = getPlayer(s);
        expect(initiativeBlocker(p, 'online_ads')).toMatch(/Fully upgraded/);
        // Online ads work best in wealthy markets (USA) and half as well in emerging ones (India).
        expect(awarenessCeiling(p, 'na') - base).toBeCloseTo(3 * RULES.tracks.adStrong);
        expect(awarenessCeiling(p, 'af') - base).toBeCloseTo(3 * RULES.tracks.adWeak);
        expect(marketingCost(p)).toBeGreaterThan(0);
        expect(initiativeCost(getPlayer(createGame({ seed: 5, homeId: 'na' })), 'mass_media')).toBeGreaterThan(first);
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
        p.completed.audit = 2;
        expect(scrutinyPressure(s, p, 'auditors')).toBe(Math.round(exposed * 0.5));

        // Meters drift toward their pressure month by month.
        p.scrutiny.auditors = 80;
        const next = getPlayer(tick(s).state);
        expect(next.scrutiny.auditors).toBeLessThan(80);
        expect(next.scrutiny.auditors).toBeGreaterThan(scrutinyPressure(s, p, 'auditors'));

        // Regulators at 60+ freeze new market entries.
        expect(initiativeBlocker(p, 'entry', 'eu')).toBeNull();
        p.scrutiny.regulators = 65;
        expect(initiativeBlocker(p, 'entry', 'eu')).toMatch(/Regulators/);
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
        expect(globalShare(s, getPlayer(s))).toBeLessThan(RULES.victoryShare);
    });
});
