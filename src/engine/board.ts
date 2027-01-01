import { RULES } from '../industries/consumer-electronics';
import { termDebt, totalDebt } from './debt';
import { creditLimit, termLimit } from './finance';
import { expectation, idleCash, idleThreshold, priceChange } from './stock';
import { scrutinyBand } from './tracks';
import type { Company, GameEvent, GameState, ScrutinyKind } from './types';

const B = RULES.board;

/** Moods from worst to best. A mood applies from its `from` sentiment upward. */
export const MOODS = [
    { name: 'Furious', face: '🤬', from: 0 },
    { name: 'Angry', face: '😠', from: B.bands[0] },
    { name: 'Annoyed', face: '😒', from: B.bands[1] },
    { name: 'Neutral', face: '😐', from: B.bands[2] },
    { name: 'Happy', face: '🙂', from: B.bands[3] },
    { name: 'Delighted', face: '😄', from: B.bands[4] }
];

/** Index into MOODS: 0 furious .. 5 delighted. */
export function moodIndex(sentiment: number): number {
    let i = 0;
    for (let k = 1; k < MOODS.length; k++) if (sentiment >= MOODS[k].from) i = k;
    return i;
}

export interface BoardFactor {
    label: string;
    detail: string;
    value: number;
}

/** Months of losses in a row, counting back from the last closed month. */
function lossStreak(state: GameState): number {
    let n = 0;
    for (let i = state.history.length - 1; i >= 0 && state.history[i].profit < 0; i--) n++;
    return n;
}

/** What the board is weighing right now. Sentiment drifts toward base + the sum of these. */
export function boardFactors(state: GameState, p: Company): BoardFactor[] {
    const factors: BoardFactor[] = [];
    // A young company is given time: losses and a weak share price weigh in gradually.
    const patience = B.graceMonths > 0 ? Math.min(1, state.month / B.graceMonths) : 1;
    const young = patience < 1 ? ' (the board is still patient with a young company)' : '';

    const losses = lossStreak(state);
    if (losses > 0) {
        const long = losses >= B.longLossMonths;
        factors.push({
            label: 'Profit',
            detail: `Losing money for ${losses} month${losses === 1 ? '' : 's'} in a row${young}`,
            value: Math.round((B.loss + (long ? B.longLoss : 0)) * patience)
        });
    } else if (state.history.length) {
        factors.push({ label: 'Profit', detail: 'Profitable last month', value: B.profit });
    }

    // The board expects the share price to keep climbing: past the target at the ten-year mark, and on from there.
    const price = state.stock.price;
    const { price: expected, basis, pe } = expectation(state);
    if (state.month > 0) {
        const gap = price / expected - 1;
        // Ahead counts in proportion. Behind counts by how many times over the price would have to double to
        // catch up, so missing by a wide margin weighs far more than missing by a little.
        const halvings = Math.log2(expected / Math.max(0.01, price));
        const value =
            gap >= 0
                ? Math.min(B.ahead, gap * B.priceWeight)
                : -Math.min(B.behind, B.perHalving * halvings * (basis === 'earnings' ? RULES.stock.peWeight : 1)) *
                  patience;
        const miss = gap < -0.5 ? ` (${Math.round((price / expected) * 100)}% of it)` : '';
        factors.push({
            label: 'Share price',
            detail:
                basis === 'earnings'
                    ? `$${price.toFixed(2)} against the $${expected.toFixed(2)} a growth company with these earnings should fetch (${pe}× earnings per share)${miss}`
                    : `$${price.toFixed(2)} against the $${expected.toFixed(2)} expected by now${miss}`,
            value: Math.round(value)
        });
    }
    const change = priceChange(state, 6);
    if (change < -0.05) {
        factors.push({
            label: 'Falling stock',
            detail: `Down ${Math.round(-change * 100)}% in six months`,
            value: -Math.round(B.fall * Math.min(1, -change / B.fallFull) * patience)
        });
    }

    const idle = idleCash(state, p);
    if (idle > 0) {
        factors.push({
            label: 'Idle cash',
            detail: `$${(idle / 1e6).toFixed(1)}M more than the business needs. The board expects a dividend`,
            value: -Math.max(1, Math.round(B.hoard * Math.min(1, idle / idleThreshold(state))))
        });
    }

    const worst = Math.max(...(Object.keys(p.scrutiny) as ScrutinyKind[]).map((k) => scrutinyBand(p, k)));
    if (worst > 0) {
        factors.push({
            label: 'Scrutiny',
            detail: ['', 'Outsiders are watching', 'Under a standing penalty', 'In crisis'][worst],
            value: -B.scrutinyPerBand * worst
        });
    }

    const owed = totalDebt(p);
    if (owed > 0) {
        // Long-term loans widen what the bank will lend, so they are measured against both limits.
        const room = creditLimit(p) + (termDebt(p) > 0 ? termLimit(p) : 0);
        const used = Math.min(1, owed / Math.max(1, room));
        factors.push({
            label: 'Debt',
            detail: `${Math.round(used * 100)}% of ${termDebt(p) > 0 ? 'what the bank will lend' : 'the credit line'} in use`,
            value: -Math.round(B.debt * used)
        });
    }
    return factors;
}

export function boardTarget(state: GameState, p: Company): number {
    const total = boardFactors(state, p).reduce<number>((sum, f) => sum + f.value, B.base);
    return Math.max(0, Math.min(100, total));
}

/** Months the board will stay furious before it acts. */
export function monthsToFiring(state: GameState): number {
    return Math.max(0, B.fireMonths - state.board.furiousMonths);
}

/** Monthly: sentiment drifts toward its target. A board left furious for too long fires the CEO. */
export function updateBoard(state: GameState, p: Company, events: GameEvent[]): void {
    const before = moodIndex(state.board.sentiment);
    state.board.sentiment += (boardTarget(state, p) - state.board.sentiment) * B.speed;
    const after = moodIndex(state.board.sentiment);
    // The firing clock runs while the board is furious and only winds back slowly when it is not, so a
    // dividend or one good month buys a little time, not a fresh start.
    state.board.furiousMonths =
        after === 0 ? state.board.furiousMonths + 1 : Math.max(0, state.board.furiousMonths - B.forgiveness);

    if (after === 0 && state.board.furiousMonths >= B.fireMonths) {
        state.status = 'lost';
        const worst = [...boardFactors(state, p)].sort((a, b) => a.value - b.value)[0];
        const why =
            worst && worst.value < 0
                ? ` What weighed most: ${worst.label.toLowerCase()} (${worst.detail.toLowerCase()}).`
                : '';
        state.endReason = `The board has lost confidence in you and voted to replace ${p.ceo ? `${p.ceo} as CEO` : 'the CEO'}. You are fired.${why}`;
        events.push({ month: state.month, kind: 'bad', title: 'You are fired', text: state.endReason });
        return;
    }
    if (after === before) return;
    const mood = MOODS[after];
    const worse = after < before;
    events.push({
        month: state.month,
        kind: worse ? 'bad' : 'good',
        title: `The board is ${mood.name.toLowerCase()} ${mood.face}`,
        text:
            after === 0
                ? `Turn things around within ${monthsToFiring(state)} months or the board will replace you.`
                : worse
                  ? 'Confidence in you is slipping. The dashboard shows what the board is weighing.'
                  : 'Confidence in you is growing.'
    });
}
