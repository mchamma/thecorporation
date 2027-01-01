import { RULES } from '../industries/consumer-electronics';
import { officerOf, ROLES } from './officers';
import { financeTeam, skillOf, supportNeed, teamSize } from './staff';
import { lvl } from './tracks';
import type { Company, GameEvent, GameState } from './types';

const C = RULES.close;
const money = (n: number) =>
    `${n < 0 ? '−' : ''}$${Math.abs(n) >= 1e6 ? `${(Math.abs(n) / 1e6).toFixed(1)}M` : `${Math.round(Math.abs(n) / 1000)}k`}`;

/** What shortens the year-end close, and by how many months each. */
export function closeFactors(company: Company): { label: string; months: number; met: boolean }[] {
    const cfo = officerOf(company, 'governance');
    const seated = !!cfo && cfo.onboarding <= 0;
    const team = financeTeam(company);
    return [
        { label: `A ${ROLES.governance.title} settled in the seat`, months: C.cfo, met: seated },
        { label: `An experienced ${ROLES.governance.title}`, months: C.experienced, met: seated && cfo!.tier >= 1 },
        { label: 'An ERP system (Audit level 1)', months: C.erp, met: lvl(company, 'audit') >= 1 },
        {
            label: 'A Finance team big enough for its work',
            months: C.team,
            met: teamSize(company, team) >= Math.max(1, supportNeed(company, team))
        },
        { label: 'A trained Finance team (above Entry Level)', months: C.skilled, met: skillOf(company, team) >= 1 }
    ];
}

/** Months after the year ends before its books are closed. */
export function closeLag(company: Company): number {
    const saved = closeFactors(company).reduce((sum, f) => sum + (f.met ? f.months : 0), 0);
    return Math.max(C.minMonths, C.baseMonths - saved);
}

/**
 * The fiscal year is the calendar year. When one ends the books are opened for closing, and they
 * close some months later: how many depends on the Finance chief and the systems behind them.
 */
export function closeBooks(state: GameState, player: Company, events: GameEvent[]): void {
    if (state.month > 0 && state.month % 12 === 0)
        state.books = { year: state.month / 12, due: state.month + closeLag(player) };
    const b = state.books;
    if (!b || state.month < b.due || (state.closed?.year ?? 0) >= b.year) return;
    const took = b.due - b.year * 12;
    state.closed = { year: b.year, month: state.month, took };
    const rows = state.history.slice((b.year - 1) * 12, b.year * 12);
    const sum = (pick: (h: (typeof rows)[number]) => number) => rows.reduce((t, h) => t + pick(h), 0);
    const cfo = officerOf(player, 'governance');
    events.push({
        month: state.month,
        kind: 'info',
        cat: 'memo',
        title: `Books closed for year ${b.year - 1}`,
        text: `The year closed ${took} ${took === 1 ? 'month' : 'months'} after it ended. Revenue ${money(sum((h) => h.revenue))}, profit ${money(sum((h) => h.profit))}, cash at year end ${money(rows[rows.length - 1]?.cash ?? player.cash)}.`,
        from: cfo ? `${cfo.name}, ${ROLES.governance.name}` : 'Finance',
        go: { panel: 'report', label: 'Open dashboard' }
    });
}
