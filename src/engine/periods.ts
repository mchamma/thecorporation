import { RULES } from '../industries/consumer-electronics';
import type { HistoryPoint } from './types';

const START_YEAR = 2020;

/** The player's results over a run of months. */
export interface PeriodSummary {
    months: number;
    revenue: number;
    grossMargin: number;
    profit: number;
    units: number;
    cashEnd: number;
    cashChange: number;
    /** Global share at the end of the period, 0..1. */
    shareEnd: number;
    shareChange: number;
    /** Share price at the end of the period. */
    priceEnd: number;
}

export interface PeriodReport {
    label: string;
    /** False while the first period of the game is still running. */
    complete: boolean;
    current: PeriodSummary;
    previous: PeriodSummary | null;
    previousLabel: string;
}

/** Sums history[from..to) for the company at `who` in the share list. */
export function summarise(
    history: HistoryPoint[],
    from: number,
    to: number,
    who: number,
    startCash = RULES.startCash
): PeriodSummary {
    const rows = history.slice(from, to);
    const sum = (pick: (h: HistoryPoint) => number) => rows.reduce((total, h) => total + pick(h), 0);
    const before = from > 0 ? history[from - 1] : null;
    const last = rows[rows.length - 1];
    const cashEnd = last?.cash ?? startCash;
    const shareEnd = last?.shares[who] ?? 0;
    return {
        months: rows.length,
        revenue: sum((h) => h.revenue),
        grossMargin: sum((h) => h.revenue - h.cogs),
        profit: sum((h) => h.profit),
        units: sum((h) => h.units),
        cashEnd,
        cashChange: cashEnd - (before?.cash ?? startCash),
        shareEnd,
        shareChange: shareEnd - (before?.shares[who] ?? 0),
        priceEnd: last?.price ?? RULES.stock.startPrice
    };
}

function periodLabel(index: number, length: 3 | 12): string {
    if (length === 12) return `FY${START_YEAR + index}`;
    return `Q${(index % 4) + 1} ${START_YEAR + Math.floor(index / 4)}`;
}

/**
 * The last completed quarter (length 3) or fiscal year (length 12) and the one before it.
 * The fiscal year is the calendar year. Until the first period closes, it reports that period so far.
 */
export function periodReport(
    history: HistoryPoint[],
    length: 3 | 12,
    who: number,
    startCash = RULES.startCash
): PeriodReport {
    const closed = Math.floor(history.length / length);
    if (closed === 0) {
        return {
            label: periodLabel(0, length),
            complete: false,
            current: summarise(history, 0, history.length, who, startCash),
            previous: null,
            previousLabel: ''
        };
    }
    const from = (closed - 1) * length;
    return {
        label: periodLabel(closed - 1, length),
        complete: true,
        current: summarise(history, from, from + length, who, startCash),
        previous: closed > 1 ? summarise(history, from - length, from, who, startCash) : null,
        previousLabel: closed > 1 ? periodLabel(closed - 2, length) : ''
    };
}
