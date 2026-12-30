import { RULES } from '../industries/consumer-electronics';
import { presentMarkets } from './market';
import { nextRandom } from './random';
import { globalShare } from './scoring';
import { lvl, lvlAvg, scrutinyBand } from './tracks';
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

/** Cases each source can bring once its meter passes 30. The player settles or contests. */
const CASES: Record<ScrutinyKind, { title: string; text: string; settle: string; fight: string }[]> = {
    regulators: [
        {
            title: 'Antitrust inquiry',
            text: 'Competition regulators are asking whether your deals with retailers shut rivals out.',
            settle: 'Offer concessions',
            fight: 'Contest the inquiry'
        },
        {
            title: 'Data privacy investigation',
            text: 'A privacy watchdog says your phones collect more location data than customers agreed to.',
            settle: 'Pay the penalty and fix it',
            fight: 'Appeal the finding'
        },
        {
            title: 'Import licence review',
            text: 'Customs officials question the safety certificates on a recent shipment.',
            settle: 'Pay for re-certification',
            fight: 'Challenge the review'
        }
    ],
    lawsuits: [
        {
            title: 'Patent infringement lawsuit',
            text: 'A patent holder claims your phones use its wireless technology without a licence.',
            settle: 'Settle and take a licence',
            fight: 'Fight it in court'
        },
        {
            title: 'Class action lawsuit',
            text: 'A law firm has signed up thousands of customers who say battery life falls short of your adverts.',
            settle: 'Settle with the class',
            fight: 'Fight it in court'
        },
        {
            title: 'Developer lawsuit',
            text: 'App developers are suing over the terms you impose on software for your phones.',
            settle: 'Settle and rewrite the terms',
            fight: 'Fight it in court'
        }
    ],
    auditors: [
        {
            title: 'Auditors refuse to sign off',
            text: 'Your auditors will not approve the accounts until revenue from distributors is re-examined.',
            settle: 'Pay for a full review',
            fight: 'Dispute their findings'
        },
        {
            title: 'Tax audit',
            text: 'Tax authorities are challenging how you book profits between regions.',
            settle: 'Pay the back taxes',
            fight: 'Dispute the assessment'
        }
    ]
};

/** Chance of winning a contested case: better with each level of the matching Governance track. */
export function fightOdds(company: Company, kind: ScrutinyKind): number {
    const track = SCRUTINY_KINDS.find((k) => k.id === kind)!.track;
    return Math.min(0.9, S.fightWin + S.fightWinPerLevel * lvl(company, track));
}

/** Settle (accept) or contest a case. Returns the news text. */
export function resolveCase(
    state: GameState,
    company: Company,
    kind: ScrutinyKind,
    amount: number,
    settle: boolean
): string {
    const pay = (n: number) => {
        company.cash -= n;
        company.monthSpend += n;
    };
    const cost = (n: number) => `$${(n / 1e6).toFixed(2)}M`;
    if (settle) {
        pay(amount);
        return `You settled for ${cost(amount)}.`;
    }
    if (nextRandom(state) < fightOdds(company, kind)) {
        company.scrutiny[kind] = Math.max(0, company.scrutiny[kind] - S.fightSwing);
        return `You contested it and won. Nothing to pay, and scrutiny eases by ${S.fightSwing}.`;
    }
    const bill = Math.round((amount * S.fightLossMult) / 10_000) * 10_000;
    pay(bill);
    company.scrutiny[kind] = Math.min(100, company.scrutiny[kind] + S.fightSwing);
    return `You contested it and lost: ${cost(bill)} in damages and costs, and scrutiny rises by ${S.fightSwing}.`;
}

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
    const base = Math.round(Math.min(100, raw) * (1 - S.cutPerLevel * lvlAvg(company, track)));
    return base;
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
                text: 'Scrutiny has passed 30. Lawsuits and investigations are now possible and get likelier the higher it goes.'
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
        // One case at a time: it waits for the player's answer.
        if (state.pending) continue;
        const pool = CASES[kind.id];
        const c = pool[Math.floor(nextRandom(state) * pool.length) % pool.length];
        const bill = Math.round((amount * S.fightLossMult) / 10_000) * 10_000;
        const odds = Math.round(fightOdds(company, kind.id) * 100);
        const cost = (n: number) => `$${(n / 1e6).toFixed(2)}M`;
        state.pending = {
            id: 'scrutiny',
            source: kind.id,
            title: c.title,
            text: `${c.text} ${kind.name} scrutiny is at ${Math.round(now)}.`,
            amount,
            options: [
                {
                    label: `${c.fight} (${odds}% chance)`,
                    desc: `Win: pay nothing and scrutiny −${S.fightSwing}. Lose: pay ${cost(bill)} and scrutiny +${S.fightSwing}. Each ${kind.track} level improves the odds.`
                },
                { label: `${c.settle} (${cost(amount)})`, desc: 'Pay now and move on.' }
            ]
        };
    }
}
