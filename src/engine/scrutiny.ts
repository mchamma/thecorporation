import { RULES } from '../industries/consumer-electronics';
import { presentMarkets } from './market';
import { nextRandom } from './random';
import { globalShare } from './scoring';
import { lvl, scrutinyBand } from './tracks';
import type { Company, GameEvent, GameState, ScrutinyKind, TrackId } from './types';

const S = RULES.scrutiny;

export const SCRUTINY_KINDS: {
    id: ScrutinyKind;
    name: string;
    icon: string;
    /** Governance track that holds this scrutiny down. */
    track: TrackId;
    driver: string;
    fine: string;
    /** Standing penalty at the action band (60+) and the crisis band (90+). */
    action: string;
    crisis: string;
}[] = [
    {
        id: 'regulators',
        name: 'Regulators',
        icon: '🏛️',
        track: 'compliance',
        driver: 'Rises with your global market share.',
        fine: 'Regulator fine',
        action: 'New market entries are frozen',
        crisis: 'Entries frozen and reach capped 15 points lower everywhere'
    },
    {
        id: 'lawsuits',
        name: 'Law firms',
        icon: '⚖️',
        track: 'legal',
        driver: 'Rises with each market you sell in, each Ecosystem level and each new generation.',
        fine: 'Lawsuit settled',
        action: 'Product projects take 50% longer',
        crisis: 'Product projects 50% longer and appeal −6 everywhere'
    },
    {
        id: 'auditors',
        name: 'Auditors',
        icon: '🧾',
        track: 'audit',
        driver: 'Rises with each market you sell in and with debt.',
        fine: 'Audit findings',
        action: 'Interest on debt +3 points',
        crisis: 'Interest +3 points and credit limit halved'
    }
];

export const BAND_NAMES = ['Calm', 'Watch', 'Action', 'Crisis'];

/** Where a scrutiny meter is heading (0-100), after the Governance track's reduction. */
export function scrutinyPressure(state: GameState, company: Company, kind: ScrutinyKind): number {
    const markets = presentMarkets(company).length;
    let raw: number;
    let track: TrackId;
    if (kind === 'regulators') {
        raw = 100 * Math.min(1, globalShare(state, company) / S.shareFull);
        track = 'compliance';
    } else if (kind === 'lawsuits') {
        raw =
            S.perMarket * markets +
            S.perEcosystem * lvl(company, 'ecosystem') +
            S.perGeneration * lvl(company, 'nextgen');
        track = 'legal';
    } else {
        // Measured against the plain credit line, so an audit penalty cannot feed itself.
        const line = Math.max(RULES.baseCreditLimit, company.last.revenue * RULES.creditRevenueMultiple);
        raw = S.perMarket * markets + S.debtWeight * Math.min(1, company.debt / line);
        track = 'audit';
    }
    return Math.round(Math.min(100, raw) * (1 - S.cutPerLevel * lvl(company, track)));
}

/** Monthly: meters drift toward their pressure; high meters bring fines and standing penalties. */
export function updateScrutiny(state: GameState, company: Company, events: GameEvent[]): void {
    for (const kind of SCRUTINY_KINDS) {
        const before = scrutinyBand(company, kind.id);
        const value = company.scrutiny[kind.id];
        company.scrutiny[kind.id] = value + (scrutinyPressure(state, company, kind.id) - value) * S.speed;
        const after = scrutinyBand(company, kind.id);
        if (after > before && after >= 2) {
            events.push({
                month: state.month,
                kind: 'bad',
                title: `${kind.name}: ${after === 3 ? 'crisis' : 'action'}`,
                text: `${after === 3 ? kind.crisis : kind.action}. Raise ${kind.track} in Governance to bring scrutiny down.`
            });
        } else if (after > before) {
            events.push({
                month: state.month,
                kind: 'info',
                title: `${kind.name} are watching`,
                text: 'Scrutiny has passed 30. Fines are now possible and get likelier the higher it goes.'
            });
        } else if (after < before && before >= 2) {
            events.push({
                month: state.month,
                kind: 'good',
                title: `${kind.name} ease off`,
                text: after >= 2 ? `Now: ${kind.action.toLowerCase()}.` : 'The standing penalty has been lifted.'
            });
        }

        const now = company.scrutiny[kind.id];
        if (now < S.watch || nextRandom(state) >= (now - 20) * S.fineChance) continue;
        const amount =
            Math.round(Math.max(100_000, company.last.revenue * S.fineRevenue * (now / 50)) / 10_000) * 10_000;
        company.cash -= amount;
        company.monthSpend += amount;
        events.push({
            month: state.month,
            kind: 'bad',
            title: kind.fine,
            text: `${kind.name} cost you $${(amount / 1e6).toFixed(2)}M this month. Scrutiny is at ${Math.round(now)}.`
        });
    }
}
