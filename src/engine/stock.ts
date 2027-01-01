import { RULES } from '../industries/consumer-electronics';
import { boost } from './officers';
import { presentMarkets } from './market';
import { nextRandom } from './random';
import { getPlayer, nextMilestone } from './scoring';
import EXPECT from '../rules/expectations.json';
import { totalDebt } from './debt';
import { lvl, scrutinyBand } from './tracks';
import type { Company, GameEvent, GameState, HistoryPoint, ScrutinyKind } from './types';

const K = RULES.stock;

const sum = (rows: HistoryPoint[], pick: (h: HistoryPoint) => number) => rows.reduce((t, h) => t + pick(h), 0);

/** The last twelve months of a figure; a shorter history is scaled up to a full year. */
function annual(history: HistoryPoint[], pick: (h: HistoryPoint) => number): number {
    const rows = history.slice(-12);
    return rows.length ? (sum(rows, pick) * 12) / rows.length : 0;
}

/** Revenue of the last six months against the six before: 0.2 means 20% higher. */
export function revenueGrowth(history: HistoryPoint[]): number {
    if (history.length < 12) return 0;
    const before = sum(history.slice(-12, -6), (h) => h.revenue);
    return before > 0 ? sum(history.slice(-6), (h) => h.revenue) / before - 1 : 0;
}

function worstBand(p: Company): number {
    return Math.max(...(Object.keys(p.scrutiny) as ScrutinyKind[]).map((k) => scrutinyBand(p, k)));
}

/** Times annual profit that investors will pay: higher for growth, lower under scrutiny. */
export function earningsMultiple(state: GameState, p: Company): number {
    const growth = Math.max(K.growthMin, Math.min(K.growthMax, revenueGrowth(state.history)));
    const raw =
        K.baseMultiple +
        K.growthWeight * growth -
        K.scrutinyPerBand * worstBand(p) +
        (state.stock.public ? K.publicPremium : 0);
    return Math.max(K.minMultiple, Math.min(K.maxMultiple, raw));
}

/** What the company is worth: a multiple of annual profit, part of annual revenue, and net cash. */
export function companyValue(state: GameState, p: Company): number {
    const profit = Math.max(
        0,
        annual(state.history, (h) => h.profit)
    );
    const revenue = annual(state.history, (h) => h.revenue);
    return Math.max(0, profit * earningsMultiple(state, p) + revenue * K.revenueWeight + p.cash - totalDebt(p));
}

/** The price the stock is drifting toward. */
export function fairPrice(state: GameState, p: Company): number {
    if (!state.history.length) return state.stock.price;
    // Investors pay a little more for a company whose CFO they trust.
    return (companyValue(state, p) / state.stock.shares) * (1 + boost(p, 'investor') / 2);
}

/** Cash the board thinks is sitting idle: anything beyond a few months of revenue (or a floor). */
export function idleThreshold(state: GameState): number {
    return Math.max(
        K.dividend.minIdle,
        sum(state.history.slice(-K.dividend.idleMonths), (h) => h.revenue)
    );
}
export function idleCash(state: GameState, p: Company): number {
    return Math.max(0, Math.floor((p.cash - idleThreshold(state)) / 100_000) * 100_000);
}

export interface IpoCheck {
    label: string;
    detail: string;
    met: boolean;
}

/** Everything that must be true before the company can list. */
export function ipoChecks(state: GameState, p: Company): IpoCheck[] {
    const I = K.ipo;
    const markets = presentMarkets(p).length;
    return [
        {
            label: `Valued at $${I.price} a share or more`,
            detail: `$${state.stock.price.toFixed(2)} now`,
            met: state.stock.price >= I.price
        },
        {
            label: `Profitable for ${I.streak} months in a row`,
            detail: `${Math.min(p.profitStreak, I.streak)} so far`,
            met: p.profitStreak >= I.streak
        },
        { label: `Selling in ${I.markets} regions or more`, detail: `${markets} now`, met: markets >= I.markets },
        {
            label: 'Audited accounts: Audit level 3 in every region you sell in',
            detail: `Company-wide level ${lvl(p, 'audit')}`,
            met: lvl(p, 'audit') >= I.auditLevel
        },
        {
            label: 'No scrutiny meter at 60 or above',
            detail: worstBand(p) >= 2 ? 'Under a standing penalty' : 'Clear',
            met: worstBand(p) < 2
        }
    ];
}

const E = RULES.financing.equity;

/** What selling new shares worth this share of the company would bring in today. */
export function equityOffer(state: GameState, size: number): { shares: number; price: number; proceeds: number } {
    const shares = Math.round(state.stock.shares * size);
    const price = state.stock.price * (1 - E.discount);
    return { shares, price, proceeds: Math.floor((shares * price) / 10_000) * 10_000 };
}

/** Months until investors will look at another round. */
export function equityWait(state: GameState): number {
    const last = state.stock.lastRaise;
    return last === undefined ? 0 : Math.max(0, last + E.gapMonths - state.month);
}

export function equityBlocker(state: GameState, size: number): string | null {
    if (!(E.sizes as readonly number[]).includes(size)) return 'Not a round investors are offered';
    const wait = equityWait(state);
    if (wait > 0) return `Investors will not look at another round for ${wait} more ${wait === 1 ? 'month' : 'months'}`;
    if (equityOffer(state, size).proceeds <= 0) return 'The company is not worth enough to raise money yet';
    return null;
}

/**
 * Sell new shares: to private investors before the listing, as a follow-on offering after it. The cash
 * arrives at once; every existing share is now a smaller part of the company, and the board notices.
 */
export function raiseEquity(state: GameState, p: Company, size: number): string | null {
    const blocker = equityBlocker(state, size);
    if (blocker) return blocker;
    const offer = equityOffer(state, size);
    state.stock.shares += offer.shares;
    state.stock.lastRaise = state.month;
    p.cash += offer.proceeds;
    p.monthFinancing += offer.proceeds;
    state.board.sentiment = Math.max(0, state.board.sentiment - E.boardPerTenth * (size / 0.1));
    state.log.push({
        month: state.month,
        kind: 'info',
        title: state.stock.public ? 'Follow-on share offering' : 'Private funding round',
        text: `Investors paid $${(offer.proceeds / 1e6).toFixed(2)}M for ${Math.round(size * 100)}% more shares at $${offer.price.toFixed(2)} each, ${Math.round(E.discount * 100)}% below the current price. Existing holders, the board included, now own a smaller part of the company.`
    });
    return null;
}

/** List the company: new shares are sold at the current price and the cash comes in. */
export function launchIpo(state: GameState, p: Company, events?: GameEvent[]): string | null {
    if (state.stock.public) return 'Already listed';
    const missing = ipoChecks(state, p).find((c) => !c.met);
    if (missing) return `Not ready to list: ${missing.label.toLowerCase()}`;
    const I = K.ipo;
    const newShares = Math.round(state.stock.shares * I.float);
    const proceeds = Math.round((newShares * state.stock.price * (1 - I.fees)) / 10_000) * 10_000;
    state.stock.shares += newShares;
    state.stock.public = true;
    state.stock.ipoMonth = state.month;
    p.cash += proceeds;
    p.monthFinancing += proceeds;
    state.board.sentiment = Math.min(100, state.board.sentiment + I.boardBonus);
    (events ?? state.log).push({
        month: state.month,
        kind: 'good',
        title: 'Listed on the stock exchange 🔔',
        text: `The IPO raised $${(proceeds / 1e6).toFixed(1)}M at $${state.stock.price.toFixed(2)} a share. Hold the price at $${K.target} or more for ${K.holdMonths} months to reach the first milestone.`
    });
    return null;
}

/** Pay cash out to shareholders. It pleases the board, and the cash leaves the company's value. */
export function payDividend(state: GameState, p: Company, amount: number): string | null {
    if (!(amount > 0)) return 'Invalid amount';
    if (amount > p.cash) return 'Not enough cash';
    const threshold = idleThreshold(state);
    p.cash -= amount;
    p.monthFinancing -= amount;
    state.stock.dividends += amount;
    state.board.sentiment = Math.min(
        100,
        state.board.sentiment + K.dividend.boardBonus * Math.min(1, amount / threshold)
    );
    state.log.push({
        month: state.month,
        kind: 'good',
        cat: 'board',
        title: 'Dividend paid',
        text: `$${(amount / 1e6).toFixed(2)}M went to shareholders ($${(amount / state.stock.shares).toFixed(2)} a share). The board approves.`
    });
    return null;
}

/** Monthly: the price moves part of the way to fair value; a listed stock also wobbles. */
export function updateStock(state: GameState, p: Company): void {
    const s = state.stock;
    let price = s.price + (fairPrice(state, p) - s.price) * K.speed;
    if (s.public) price *= 1 + (nextRandom(state) * 2 - 1) * K.noise;
    s.price = Math.max(K.minPrice, Math.round(price * 100) / 100);
    s.above = s.public && s.price >= nextMilestone(state) ? s.above + 1 : 0;
    s.floor = s.price <= K.minPrice ? s.floor + 1 : 0;
}

/** Price change over the last `months` months: −0.2 means down 20%. */
export function priceChange(state: GameState, months: number): number {
    const h = state.history;
    const then = h.length > months ? h[h.length - 1 - months].price : K.startPrice;
    return then > 0 ? state.stock.price / then - 1 : 0;
}

/**
 * The share price strong play reaches by now from the player's home region: measured year by year
 * from the scripted player (rules/expectations.json), compounding smoothly within each year.
 */
export function referencePrice(state: GameState): number {
    const paths: Record<string, number[]> = EXPECT.reference;
    const path = paths[getPlayer(state).homeId] ?? paths.na;
    const years = state.month / 12;
    const last = path.length;
    if (years >= last) return path[last - 1] * Math.pow(EXPECT.afterGrowth, years - last);
    const at = (y: number) => (y <= 0 ? K.startPrice : path[y - 1]);
    const y = Math.floor(years);
    return at(y) * Math.pow(at(y + 1) / at(y), years - y);
}

/** The share of strong play the board asks for at this game's difficulty. */
export function difficultyShare(state: GameState): number {
    return EXPECT.difficulty[state.difficulty ?? 'normal'];
}

/**
 * Where the board expects the price to be by now: a share of what strong play reaches from this home
 * region. On normal that is half of it; on hard, nearly all of it. Because it is measured from the
 * game itself it can always be reached, and it flattens when a mature company's growth does.
 */
export function expectedPrice(state: GameState): number {
    return expectation(state).price;
}

/** Profit of the last twelve months for each share in issue; 0 before a full year is on the books. */
export function earningsPerShare(state: GameState): number {
    if (state.history.length < 12) return 0;
    return sum(state.history.slice(-12), (h) => h.profit) / state.stock.shares;
}

/** The P/E the board expects of a growth company at this game's difficulty. */
export function expectedPE(state: GameState): number {
    return K.expectedPE[state.difficulty ?? 'normal'];
}

/**
 * What the board expects and why: the price for the date, or, when that is higher, what a growth
 * company earning this much should trade at. `basis` says which of the two is asking.
 */
export function expectation(state: GameState): { price: number; basis: 'date' | 'earnings'; pe: number } {
    const byDate = referencePrice(state) * difficultyShare(state);
    const pe = expectedPE(state);
    const byEarnings = earningsPerShare(state) * pe;
    return byEarnings > byDate ? { price: byEarnings, basis: 'earnings', pe } : { price: byDate, basis: 'date', pe };
}
