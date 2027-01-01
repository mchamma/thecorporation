import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { PLAYER_COLOR, RIVALS, RULES } from '../industries/consumer-electronics';
import { defaultStartFunds, moveFunds, seedFunds, validShares, validStartFunds, zeroBudgets } from './budget';
import { checkAdvisor } from './advisor';
import { closeBooks } from './books';
import { welcomeMemo, writeMemos } from './memos';
import { isMemo, newsCat, tagNews } from './news';
import { act, progressLessons, study } from './ceo';
import { runCompetitors } from './competition';
import { updateBoard } from './board';
import { resolveDecision, rollEvent } from './events';
import { closeMonth, emptyFinancials, repayLoan, takeLoan, takeTermLoan } from './finance';
import { cancelInitiative, hireFirm, progressInitiatives, setCrew, startInitiative } from './initiatives';
import { setShifts, syncCapacity } from './factory';
import { allocateDemand, emptyPosition, growMarkets, marketPrice, refreshPrices } from './market';
import { evaluateOutcome, getPlayer, globalShare } from './scoring';
import { hireOfficer, openShortlists, setOfficerPay, updateOfficers } from './officers';
import { agingRate } from './tracks';
import { answerClaim, updateCases, updateScrutiny } from './scrutiny';
import {
    hire,
    layOff,
    openFinanceTeam,
    openTeams,
    progressTraining,
    train,
    updateSalesAvg,
    updateSupport
} from './staff';
import { launchIpo, payDividend, raiseEquity, updateStock } from './stock';
import type { CommandResult, Company, Difficulty, GameCommand, GameEvent, GameState, TickResult } from './types';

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
    home.awareness = isPlayer ? RULES.homeAwareness : RULES.rivalHomeAwareness;
    home.reach = isPlayer ? RULES.homeReach : RULES.rivalHomeReach;
    home.enteredMonth = -18;
    // The player's factories are regional; the first one is at home. Rivals run one pooled factory.
    if (isPlayer) {
        Object.assign(home, RULES.supply.home);
        // Nobody knows the phone yet, so the factory makes only a first small batch.
        home.forecast = GAME_START_BATCH;
    }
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
        // Day-one funds at the default split; replaced when the player first sets budgets.
        funds: { ...RULES.startFunds },
        lastFunded: zeroBudgets(),
        spent: zeroBudgets(),
        supplyResilience: 0,
        staff: {},
        skill: {},
        training: {},
        shortMonths: {},
        cases: [],
        genBehind: 0,
        lastLocalCase: {},
        refit: {},
        officers: {},
        candidates: {},
        officerEvent: 0,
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
    openTeams(company);
    syncCapacity(company);
    return company;
}

/** Phones the home factory expects to sell in the first month. */
const GAME_START_BATCH = 50;

export function createGame(opts: {
    seed: number;
    homeId: string;
    name?: string;
    hq?: string;
    ceo?: string;
    difficulty?: Difficulty;
}): GameState {
    const homeId = COUNTRY_BY_ID[opts.homeId] ? opts.homeId : 'na';
    const companies = [
        makeCompany('player', opts.name?.trim() || 'Your Corporation', PLAYER_COLOR, true, homeId, RULES.startAppeal)
    ];
    companies[0].cash = RULES.playerCash[opts.difficulty ?? 'normal'] ?? RULES.startCash;
    companies[0].funds = defaultStartFunds(companies[0].cash);
    companies[0].product.ageMonths = RULES.playerPhoneAge;
    if (opts.hq) companies[0].hq = opts.hq;
    const ceo = opts.ceo?.trim();
    if (ceo) companies[0].ceo = ceo;
    const taken = new Set([homeId]);
    for (const r of RIVALS) {
        const home = r.homes.find((h) => !taken.has(h))!;
        taken.add(home);
        companies.push(makeCompany(r.id, r.name, r.color, false, home, r.appeal));
    }
    const state: GameState = {
        version: 30,
        seed: opts.seed,
        rng: opts.seed | 0,
        month: 0,
        nextUid: 1,
        companies,
        demand: {},
        modifiers: [],
        pending: null,
        difficulty: opts.difficulty ?? 'normal',
        warning: null,
        advisor: { fired: [], streaks: {} },
        board: { sentiment: RULES.board.start, furiousMonths: 0 },
        stock: {
            price: RULES.stock.startPrice,
            shares: RULES.stock.shares,
            public: false,
            ipoMonth: null,
            dividends: 0,
            above: 0,
            floor: 0
        },
        squeezed: 0,
        budgetDue: true,
        log: [
            {
                month: 0,
                kind: 'info',
                title: 'Day one',
                text: `${ceo ? `Welcome, ${ceo}. ` : ''}You are CEO. ${opts.hq ? `From your headquarters in ${opts.hq}, your` : 'Your'} first phone is ready to sell in ${COUNTRY_BY_ID[homeId].name}, but nobody has heard of it yet. You have $${(companies[0].cash / 1e6).toFixed(0)}M to change that. Start by hiring the chief officers who will run your departments.`,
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
    openShortlists(state, companies[0]);
    return state;
}

function applyTo(state: GameState, cmd: GameCommand): string | null {
    const player = getPlayer(state);
    if (state.status !== 'playing') return 'The game is over';
    switch (cmd.type) {
        case 'startInitiative':
            return startInitiative(state, player, cmd.defId, cmd.countryId, cmd.crew);
        case 'setCrew':
            return setCrew(player, cmd.uid, cmd.crew);
        case 'hireFirm':
            return hireFirm(player, cmd.uid);
        case 'cancelInitiative':
            return cancelInitiative(player, cmd.uid);
        case 'answerClaim':
            return answerClaim(state, player, cmd.uid, cmd.settle);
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
        case 'setTransfer': {
            const pos = player.markets[cmd.countryId];
            // It can be settled before the region is entered, as part of planning the entry.
            if (!pos) return 'No such market';
            if (cmd.countryId === player.homeId) return 'The home region ships out, not in';
            pos.transfer = !!cmd.on;
            return null;
        }
        case 'setShifts':
            return setShifts(state, player, cmd.countryId, cmd.shifts);
        case 'setBudgets': {
            const shares = validShares(cmd.shares);
            if (typeof shares === 'string') return shares;
            if (state.budgetDue) {
                const start = validStartFunds(player, cmd.start ?? defaultStartFunds(player.cash));
                if (typeof start === 'string') return start;
                seedFunds(player, start);
            }
            player.budgetShare = shares;
            state.budgetDue = false;
            return null;
        }
        case 'moveFunds':
            return moveFunds(player, cmd.dept, cmd.amount);
        case 'loan':
            return takeLoan(player, cmd.amount);
        case 'repay':
            return repayLoan(player, cmd.amount);
        case 'termLoan':
            return takeTermLoan(player, state.month, cmd.amount);
        case 'raiseEquity':
            return raiseEquity(state, player, cmd.size);
        case 'hire':
            return hire(player, cmd.team, cmd.steps ?? 1, cmd.people);
        case 'layOff':
            return layOff(state, player, cmd.team, cmd.steps ?? 1, cmd.people);
        case 'train':
            return train(player, cmd.team);
        case 'hireOfficer': {
            const failed = hireOfficer(state, player, cmd.dept, cmd.index);
            // Their first memo: thanks, and what they would do first.
            if (!failed) state.log.push(welcomeMemo(state, player, cmd.dept));
            return failed;
        }
        case 'setOfficerPay':
            return setOfficerPay(player, cmd.dept, cmd.pay);
        case 'launchIpo':
            return launchIpo(state, player);
        case 'payDividend':
            return payDividend(state, player, cmd.amount);
        case 'resolveDecision':
            return resolveDecision(state, player, cmd.option);
        case 'ceoStudy':
            return study(state, player, cmd.lesson);
        case 'ceoAct':
            return act(state, player, cmd.lesson);
        case 'dismissWarning':
            if (!state.warning) return 'No warning to dismiss';
            state.warning = null;
            return null;
    }
}

/** Apply one player command without advancing time. Never mutates the input state. */
export function applyCommand(state: GameState, cmd: GameCommand): CommandResult {
    const draft = structuredClone(state);
    const error = applyTo(draft, cmd);
    return error ? { state, ok: false, error } : { state: draft, ok: true };
}

/** Advance the simulation by one month. Pure: returns a new state and the month's events. */
/**
 * One month. With `defer`, a decision with a real choice is left waiting (on the dashboard) for
 * `RULES.close.decisionMonths` before it is settled; without it, it is settled at once.
 */
export function tick(input: GameState, commands: GameCommand[] = [], opts: { defer?: boolean } = {}): TickResult {
    if (input.status !== 'playing') return { state: input, events: [] };
    const state = structuredClone(input);
    const events: GameEvent[] = [];
    const player = getPlayer(state);
    openFinanceTeam(player);

    // 1. Player commands. An unanswered decision defaults to its cautious last option.
    for (const cmd of commands) applyTo(state, cmd);
    if (state.pending) {
        const d = state.pending;
        const choice = d.options.length > 1;
        const waited = state.month - (d.since ?? state.month);
        if (!opts.defer || !choice || waited >= RULES.close.decisionMonths - 1) {
            const last = d.options.length - 1;
            if (opts.defer && choice)
                events.push({
                    month: state.month + 1,
                    kind: 'info',
                    cat: 'board',
                    title: `Decided for you: ${d.title}`,
                    text: `It waited ${RULES.close.decisionMonths} months for your answer, so the cautious choice was made: ${d.options[last].label}.`
                });
            resolveDecision(state, player, last);
        }
    }
    state.warning = null;
    // Budgets never set on day one: the default shares apply.
    state.budgetDue = false;

    state.month += 1;

    // 2. Competitor decisions, then initiative progress and completions.
    runCompetitors(state);
    progressInitiatives(state, events);
    progressTraining(state, events);
    progressLessons(state, getPlayer(state), events);
    // A firm pitching for work is news from outside; the rest is the company's own doing.
    for (const e of events) if (/has time to spare/.test(e.title)) e.cat = 'external';
    tagNews(events, 0, 'gossip');

    // 3. Product aging, organic market growth and expiring modifiers.
    state.modifiers = state.modifiers.filter((m) => m.until >= state.month);
    for (const c of state.companies) {
        // How far each phone trails the newest one anyone else sells.
        const newest = Math.max(
            0,
            ...state.companies.filter((o) => o !== c && !o.bankrupt).map((o) => o.product.generation)
        );
        c.genBehind = Math.max(0, newest - c.product.generation);
        // A platform-minded CTO keeps the phone fresh for longer.
        c.product.ageMonths += agingRate(c);
        if (!c.bankrupt) growMarkets(c, c.isPlayer ? undefined : player);
    }

    // Regulators, law firms and auditors react to how big and exposed the player has become.
    let mark = events.length;
    updateCases(state, player, events);
    updateScrutiny(state, player, events);
    tagNews(events, mark, 'legal');

    // 4. Demand and allocation among competitors.
    allocateDemand(state);

    // 5-7. Capacity-limited sales, P&L, collections, debt and cash.
    mark = events.length;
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

    // Money matters come from the board's side of the house.
    tagNews(events, mark, 'board');

    // 8. Events, KPIs and outcome.
    mark = events.length;
    rollEvent(state, player, events);
    tagNews(events, mark, 'external');
    mark = events.length;
    // Chief officers: loyalty moves, and one of them may want to talk.
    updateOfficers(state, player, events);
    // Teams too small for what they have built are warned, then start losing levels.
    updateSalesAvg(player);
    updateSupport(state, player, events);

    tagNews(events, mark, 'gossip');

    updateStock(state, player);
    state.history.push({
        cash: player.cash,
        revenue: player.last.revenue,
        cogs: player.last.cogs,
        units: player.last.unitsSold,
        price: state.stock.price,
        profit: player.last.profit,
        shares: state.companies.map((c) => globalShare(state, c)),
        regions: Object.fromEntries(
            COUNTRIES.filter((c) => player.markets[c.id].present).map((c) => {
                const m = player.markets[c.id];
                return [
                    c.id,
                    {
                        demand: Math.floor(m.demand),
                        local: m.units - m.shipped,
                        shipped: m.shipped,
                        capacity: m.capacity,
                        drivers: m.drivers
                    }
                ];
            })
        )
    });
    mark = events.length;
    evaluateOutcome(state);
    if (state.status === 'playing') updateBoard(state, player, events);
    if (state.status === 'playing') checkAdvisor(state, player, events);
    tagNews(events, mark, 'board');
    if (state.status === 'playing') closeBooks(state, player, events);
    if (state.pending && state.pending.since === undefined) state.pending.since = state.month;
    // The chief officers put their advice in writing.
    if (state.status === 'playing') writeMemos(state, player, events);

    state.log.push(...events);
    // Old memos are cleared away; the news stays as the record of what happened.
    // So is every memo of a fiscal year once that year's books are closed.
    const closedThrough = state.closed ? state.closed.year * 12 : -1;
    state.log = state.log.filter(
        (e) => !isMemo(newsCat(e)) || (state.month - e.month <= RULES.memo.expireMonths && e.month > closedThrough)
    );
    if (state.log.length > MAX_LOG) state.log = state.log.slice(-MAX_LOG);
    return { state, events };
}
