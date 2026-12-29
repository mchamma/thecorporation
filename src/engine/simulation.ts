import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { PLAYER_COLOR, RIVALS, RULES } from '../industries/consumer-electronics';
import { seedFunds, validShares, zeroBudgets } from './budget';
import { runCompetitors } from './competition';
import { resolveDecision, rollEvent } from './events';
import { closeMonth, emptyFinancials, repayLoan, takeLoan } from './finance';
import { progressInitiatives, startInitiative } from './initiatives';
import { allocateDemand, emptyPosition, growMarkets, marketPrice, refreshPrices } from './market';
import { evaluateOutcome, getPlayer, globalShare } from './scoring';
import { updateScrutiny } from './scrutiny';
import { lvl } from './tracks';
import type { CommandResult, Company, DeptBudgets, GameCommand, GameEvent, GameState, TickResult } from './types';

const MAX_LOG = 300;

function makeCompany(
    id: string,
    name: string,
    color: number,
    isPlayer: boolean,
    homeId: string,
    appeal: number
): Company {
    const markets = Object.fromEntries(COUNTRIES.map((c) => [c.id, emptyPosition()]));
    const home = markets[homeId];
    home.present = true;
    home.awareness = RULES.homeAwareness;
    home.reach = RULES.homeReach;
    home.enteredMonth = -18;
    const company: Company = {
        id,
        name,
        color,
        isPlayer,
        homeId,
        cash: RULES.startCash,
        debt: 0,
        receivables: 0,
        inventory: 0,
        capacity: RULES.startCapacity,
        unitCost: RULES.startUnitCost,
        collectionRate: RULES.startCollectionRate,
        marketingPaused: false,
        pricePosition: 'standard',
        budgetShare: { ...RULES.defaultBudgetShares },
        // Day-one funds at the default shares; re-sized when the player first sets budgets.
        funds: Object.fromEntries(
            Object.entries(RULES.defaultBudgetShares).map(([d, share]) => [d, Math.round(RULES.budgetSeed * share)])
        ) as DeptBudgets,
        lastFunded: zeroBudgets(),
        spent: zeroBudgets(),
        supplyResilience: 0,
        scrutiny: { regulators: 0, lawsuits: 0, auditors: 0 },
        forecast: Math.round(RULES.startCapacity * 0.8),
        product: { generation: 1, baseAppeal: appeal, ageMonths: 6 },
        markets,
        active: [],
        // Rivals start with their first advertising levels in place.
        completed: isPlayer ? { [`entry@${homeId}`]: 1 } : { [`entry@${homeId}`]: 1, online_ads: 1, mass_media: 1 },
        monthSpend: 0,
        monthFinancing: 0,
        pendingWriteOff: 0,
        last: emptyFinancials(),
        profitStreak: 0,
        bankrupt: false
    };
    home.price = marketPrice(company, COUNTRY_BY_ID[homeId]);
    return company;
}

export function createGame(opts: { seed: number; homeId: string; name?: string }): GameState {
    const homeId = COUNTRY_BY_ID[opts.homeId] ? opts.homeId : 'na';
    const companies = [
        makeCompany('player', opts.name?.trim() || 'Your Corporation', PLAYER_COLOR, true, homeId, RULES.startAppeal)
    ];
    const taken = new Set([homeId]);
    for (const r of RIVALS) {
        const home = r.homes.find((h) => !taken.has(h))!;
        taken.add(home);
        companies.push(makeCompany(r.id, r.name, r.color, false, home, r.appeal));
    }
    const state: GameState = {
        version: 7,
        seed: opts.seed,
        rng: opts.seed | 0,
        month: 0,
        nextUid: 1,
        companies,
        demand: {},
        modifiers: [],
        pending: null,
        budgetDue: true,
        log: [
            {
                month: 0,
                kind: 'info',
                title: 'Day one',
                text: `You are CEO. Your first phone is selling at home in ${COUNTRY_BY_ID[homeId].name}.`,
                countryId: homeId
            }
        ],
        history: [],
        status: 'playing',
        endReason: ''
    };
    // Prime demand so the first screen shows a believable market before any tick.
    allocateDemand(state);
    for (const c of state.companies) {
        for (const k of COUNTRIES) {
            const pos = c.markets[k.id];
            pos.share = pos.demand / (state.demand[k.id] || 1);
        }
    }
    return state;
}

function applyTo(state: GameState, cmd: GameCommand): string | null {
    const player = getPlayer(state);
    if (state.status !== 'playing') return 'The game is over';
    switch (cmd.type) {
        case 'startInitiative':
            return startInitiative(state, player, cmd.defId, cmd.countryId);
        case 'setPricePosition':
            if (!RULES.pricePositions[cmd.position]) return 'Unknown price positioning';
            player.pricePosition = cmd.position;
            refreshPrices(player);
            return null;
        case 'setPriceOffset': {
            const country = COUNTRY_BY_ID[cmd.countryId];
            const pos = country && player.markets[country.id];
            if (!pos || !pos.present) return 'Not operating in this market';
            const offset = Math.round(cmd.offset);
            if (Math.abs(offset) > RULES.maxPriceOffset) return 'Price tweak out of range';
            pos.priceOffset = offset;
            pos.price = marketPrice(player, country);
            return null;
        }
        case 'setBudgets': {
            const shares = validShares(cmd.shares);
            if (typeof shares === 'string') return shares;
            player.budgetShare = shares;
            if (state.budgetDue) seedFunds(player);
            state.budgetDue = false;
            return null;
        }
        case 'loan':
            return takeLoan(player, cmd.amount);
        case 'repay':
            return repayLoan(player, cmd.amount);
        case 'resolveDecision':
            return resolveDecision(state, player, cmd.option);
    }
}

/** Apply one player command without advancing time. Never mutates the input state. */
export function applyCommand(state: GameState, cmd: GameCommand): CommandResult {
    const draft = structuredClone(state);
    const error = applyTo(draft, cmd);
    return error ? { state, ok: false, error } : { state: draft, ok: true };
}

/** Advance the simulation by one month. Pure: returns a new state and the month's events. */
export function tick(input: GameState, commands: GameCommand[] = []): TickResult {
    if (input.status !== 'playing') return { state: input, events: [] };
    const state = structuredClone(input);
    const events: GameEvent[] = [];
    const player = getPlayer(state);

    // 1. Player commands. An unanswered decision defaults to its cautious last option.
    for (const cmd of commands) applyTo(state, cmd);
    if (state.pending) resolveDecision(state, player, state.pending.options.length - 1);
    // Budgets never set on day one: the default shares apply.
    state.budgetDue = false;

    state.month += 1;

    // 2. Competitor decisions, then initiative progress and completions.
    runCompetitors(state);
    progressInitiatives(state, events);

    // 3. Product ageing, organic market growth and expiring modifiers.
    state.modifiers = state.modifiers.filter((m) => m.until >= state.month);
    for (const c of state.companies) {
        c.product.ageMonths += 1;
        if (!c.bankrupt) growMarkets(c, !c.isPlayer && lvl(player, 'legal') >= 3 ? player : undefined);
    }

    // Regulators, law firms and auditors react to how big and exposed the player has become.
    updateScrutiny(state, player, events);

    // 4. Demand and allocation among competitors.
    allocateDemand(state);

    // 5-7. Capacity-limited sales, P&L, collections, debt and cash.
    for (const c of state.companies) {
        if (c.bankrupt) continue;
        closeMonth(state, c, events);
        if (c.bankrupt && !c.isPlayer) {
            for (const k of COUNTRIES) Object.assign(c.markets[k.id], emptyPosition());
            c.active = [];
            events.push({
                month: state.month,
                kind: 'rival',
                title: `${c.name} collapses`,
                text: 'A competitor has run out of cash and left every market.'
            });
        }
    }

    // 8. Events, KPIs and outcome.
    rollEvent(state, player, events);
    state.history.push({
        cash: player.cash,
        revenue: player.last.revenue,
        profit: player.last.profit,
        shares: state.companies.map((c) => globalShare(state, c))
    });
    evaluateOutcome(state);

    state.log.push(...events);
    if (state.log.length > MAX_LOG) state.log = state.log.slice(-MAX_LOG);
    return { state, events };
}
