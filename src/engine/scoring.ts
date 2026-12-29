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
    shareMet: boolean;
    marketsMet: boolean;
    streakMet: boolean;
}

export function objectives(state: GameState): Objectives {
    const p = getPlayer(state);
    const share = globalShare(state, p);
    const markets = presentMarkets(p).length;
    return {
        share,
        markets,
        streak: p.profitStreak,
        shareMet: share >= RULES.victoryShare,
        marketsMet: markets >= RULES.victoryMarkets,
        streakMet: p.profitStreak >= RULES.victoryStreak
    };
}

export function evaluateOutcome(state: GameState): void {
    const p = getPlayer(state);
    const o = objectives(state);
    if (p.bankrupt) {
        state.status = 'lost';
        state.endReason = 'The corporation could not meet its obligations and the banks refused further credit.';
    } else if (o.shareMet && o.marketsMet && o.streakMet) {
        state.status = 'won';
        state.endReason = `You built a global leader in ${Math.floor(state.month / 12)} years and ${state.month % 12} months.`;
    } else if (state.month >= RULES.totalMonths) {
        state.status = 'lost';
        state.endReason = 'Ten years have passed and the board has lost patience. The targets were not met.';
    }
}

export function finalScore(state: GameState): number {
    const p = getPlayer(state);
    const o = objectives(state);
    const base = Math.round(o.share * 10000) + o.markets * 100 + Math.round((p.cash - p.debt) / 100_000);
    const speed = state.status === 'won' ? (RULES.totalMonths - state.month) * 50 + 2000 : 0;
    return Math.max(0, base + speed);
}
