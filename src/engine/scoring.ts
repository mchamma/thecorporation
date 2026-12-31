import { COUNTRIES } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { presentMarkets } from './market';
import type { Company, GameState } from './types';

/** Units sold as a share of total demand across all playable markets. */
export function globalShare(state: GameState, company: Company): number {
    let units = 0;
    let total = 0;
    for (const c of COUNTRIES) {
        units += company.markets[c.id].units;
        total += state.demand[c.id] ?? 0;
    }
    return total > 0 ? units / total : 0;
}

export function getPlayer(state: GameState): Company {
    return state.companies[0];
}

export interface Objectives {
    share: number;
    markets: number;
    streak: number;
    price: number;
    listed: boolean;
    /** Months in a row the listed price has held at or above the target. */
    held: number;
    priceMet: boolean;
    /** The share price milestone being worked toward, and how many have been reached. */
    goal: number;
    milestones: number;
}

/** The share price to hold next: the listed milestones in turn, then doubling without end. */
export function nextMilestone(state: GameState): number {
    const M = RULES.stock.milestones;
    const i = state.stock.milestones ?? 0;
    return i < M.length ? M[i] : M[M.length - 1] * Math.pow(2, i - M.length + 1);
}

export function objectives(state: GameState): Objectives {
    const p = getPlayer(state);
    return {
        share: globalShare(state, p),
        markets: presentMarkets(p).length,
        streak: p.profitStreak,
        price: state.stock.price,
        listed: state.stock.public,
        held: state.stock.above,
        priceMet: state.stock.public && state.stock.price >= nextMilestone(state),
        goal: nextMilestone(state),
        milestones: state.stock.milestones ?? 0
    };
}

const E = RULES.end;

/** Rivals' share of the phones sold by all companies last month. */
export function rivalShareOfSales(state: GameState): number {
    const all = state.companies.reduce((sum, c) => sum + c.last.unitsSold, 0);
    return all > 0 ? 1 - getPlayer(state).last.unitsSold / all : 0;
}

export type ShareTone = 'neutral' | 'good' | 'warn' | 'bad';

/**
 * How the player stands against the two rivals, for colouring the global share: neutral while it is
 * too early to judge, green with at least a fair third of the three companies' sales, yellow when
 * behind, red once rivals are close to the share that loses the game and that rule is in force or a year away.
 */
export function shareStanding(state: GameState): { tone: ShareTone; label: string; rivals: number } {
    const E = RULES.end;
    const rivals = rivalShareOfSales(state);
    const sold = state.companies.reduce((sum, c) => sum + c.last.unitsSold, 0);
    if (sold <= 0 || state.month < RULES.board.graceMonths)
        return { tone: 'neutral', label: 'Too early to judge', rivals };
    // Red comes before the losing level, and before the rule starts to count, while there is still time to act.
    if (rivals >= E.rivalShareWarning) {
        if (state.month < E.rivalShareFromMonth - E.rivalShareWarningLeadMonths)
            return { tone: 'warn', label: 'Far behind', rivals };
        return {
            tone: 'bad',
            label: rivals >= E.rivalShareOfSales ? 'Being squeezed out' : 'Close to being squeezed out',
            rivals
        };
    }
    if (rivals > 2 / 3) return { tone: 'warn', label: 'Behind your rivals', rivals };
    return { tone: 'good', label: 'Holding your own', rivals };
}

export function evaluateOutcome(state: GameState): void {
    const p = getPlayer(state);
    if (p.bankrupt) {
        state.status = 'lost';
        state.endReason = 'The corporation could not meet its obligations and the banks refused further credit.';
    } else if (state.stock.public && state.stock.above >= RULES.stock.holdMonths) {
        // A milestone, not an ending: the game stops to mark it and carries on toward the next.
        const reached = nextMilestone(state);
        state.stock.milestones = (state.stock.milestones ?? 0) + 1;
        state.stock.above = 0;
        const next = nextMilestone(state);
        const usd = (n: number) => '$' + n.toLocaleString('en-US');
        const when = Math.floor(state.month / 12) + ' years and ' + (state.month % 12) + ' months';
        const text =
            'Your shares have held at ' +
            usd(reached) +
            ' or more for ' +
            RULES.stock.holdMonths +
            ' months, ' +
            when +
            ' in. The next milestone is ' +
            usd(next) +
            '.';
        state.log.push({ month: state.month, kind: 'good', title: 'Milestone: ' + usd(reached) + ' a share', text });
        if (!state.pending)
            state.pending = {
                id: 'milestone',
                title: '🏆 ' + usd(reached) + ' a share',
                text,
                amount: 0,
                options: [{ label: 'Keep going', desc: 'Next: hold ' + usd(next) + '.' }]
            };
    } else if (state.stock.floor >= E.sharePriceFloorMonths) {
        state.status = 'lost';
        state.endReason = `Your shares have been worthless for ${E.sharePriceFloorMonths} months. The investors have wound the company up.`;
    } else {
        // Rivals squeezing you out: counted only once every company has had time to get going.
        const all = state.companies.reduce((sum, c) => sum + c.last.unitsSold, 0);
        const mine = all > 0 ? p.last.unitsSold / all : 1;
        const squeezed = state.month >= E.rivalShareFromMonth && 1 - mine >= E.rivalShareOfSales;
        state.squeezed = squeezed ? state.squeezed + 1 : 0;
        if (state.squeezed >= E.rivalShareMonths) {
            state.status = 'lost';
            state.endReason = `Rivals have taken more than ${Math.round(E.rivalShareOfSales * 100)}% of all phones sold. There is no room left for you in the market.`;
        }
    }
}

export function finalScore(state: GameState): number {
    const p = getPlayer(state);
    const o = objectives(state);
    const base =
        Math.round(o.price * 100) + Math.round(o.share * 10000) + o.markets * 100 + Math.round((p.cash - p.debt) / 1e6);
    // Each share price milestone reached is worth a bonus.
    const speed = (state.stock.milestones ?? 0) * 2000;
    return Math.max(0, base + speed);
}
