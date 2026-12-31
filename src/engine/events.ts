import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { presentMarkets } from './market';
import { resolveOfficerDecision } from './officers';
import { nextRandom, pick } from './random';
import { resolveCase } from './scrutiny';
import { supportNeed, teamKey, teamSize } from './staff';
import { lvl } from './tracks';
import type { Company, GameEvent, GameState } from './types';

type EventKind =
    'supply' | 'recession' | 'boom' | 'viral' | 'currency' | 'pricewar' | 'recall' | 'retailer' | 'tradeshow';

const WEIGHTS: [EventKind, number][] = [
    ['supply', 2],
    ['recession', 2],
    ['boom', 2],
    ['viral', 2],
    ['currency', 2],
    ['pricewar', 2],
    ['recall', 1],
    ['retailer', 2],
    ['tradeshow', 2]
];

/**
 * How likely a product defect is next to the base rate, and why: a newly launched generation and a
 * short-staffed Engineering team raise it, Product design lowers it.
 */
export function recallRisk(company: Company): { mult: number; reasons: string[] } {
    const R = RULES.recall;
    const reasons: string[] = [];
    let mult = 1;
    const age = Math.round(company.product.ageMonths);
    if (company.product.generation > 1 && company.product.ageMonths < R.launchMonths) {
        mult *= R.launchMult;
        reasons.push(`generation ${company.product.generation} launched ${age} ${age === 1 ? 'month' : 'months'} ago`);
    }
    if (company.product.rushed && company.product.ageMonths < R.launchMonths) {
        mult *= R.rushedMult;
        reasons.push('the launch was rushed by a consulting firm');
    }
    const key = teamKey('product');
    if (teamSize(company, key) < supportNeed(company, key)) {
        mult *= R.shortStaffedMult;
        reasons.push('Engineering is short-staffed');
    }
    const design = lvl(company, 'design');
    mult *= Math.max(0, 1 - R.cutPerDesignLevel * design);
    return { mult, reasons };
}

function money(n: number): string {
    return n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1000)}k`;
}

export function rollEvent(state: GameState, player: Company, events: GameEvent[]): void {
    if (state.month < 4 || state.pending || nextRandom(state) > RULES.eventChance) return;

    const risk = recallRisk(player);
    const weights = WEIGHTS.map(([k, w]): [EventKind, number] => [k, k === 'recall' ? w * risk.mult : w]);
    const totalWeight = weights.reduce((s, w) => s + w[1], 0);
    let r = nextRandom(state) * totalWeight;
    let kind: EventKind = 'boom';
    for (const [k, w] of weights) {
        r -= w;
        if (r <= 0) {
            kind = k;
            break;
        }
    }

    const mine = presentMarkets(player);
    const anyCountry = pick(state, COUNTRIES);
    const myCountry = COUNTRY_BY_ID[pick(state, mine)];
    const push = (e: Omit<GameEvent, 'month'>) => events.push({ month: state.month, ...e });

    switch (kind) {
        case 'supply': {
            state.modifiers.push({
                kind: 'unitCost',
                mult: 1 + RULES.supply.shortageCostIncrease,
                until: state.month + 6,
                label: 'Component shortage'
            });
            push({
                kind: 'bad',
                title: 'Component shortage',
                text: `A chip shortage raises everyone's unit costs by up to ${Math.round(RULES.supply.shortageCostIncrease * 100)}% for six months. Each level of Supply resilience halves it for the phones made in that region.`
            });
            break;
        }
        case 'recession':
            state.modifiers.push({
                kind: 'demand',
                countryId: anyCountry.id,
                mult: 0.78,
                until: state.month + 8,
                label: 'Recession'
            });
            push({
                kind: 'bad',
                title: `Recession in ${anyCountry.name}`,
                text: 'Demand there drops by about a fifth for eight months.',
                countryId: anyCountry.id
            });
            break;
        case 'boom':
            state.modifiers.push({
                kind: 'demand',
                countryId: anyCountry.id,
                mult: 1.22,
                until: state.month + 8,
                label: 'Consumer boom'
            });
            push({
                kind: 'good',
                title: `Consumer boom in ${anyCountry.name}`,
                text: 'Demand there is up by about a fifth for eight months.',
                countryId: anyCountry.id
            });
            break;
        case 'viral': {
            const pos = player.markets[myCountry.id];
            pos.awareness = Math.min(0.97, pos.awareness + 0.1);
            push({
                kind: 'good',
                title: 'Viral review',
                text: `A glowing review spreads in ${myCountry.name}. Awareness jumps to ${Math.round(pos.awareness * 100)}%.`,
                countryId: myCountry.id
            });
            break;
        }
        case 'currency':
            state.modifiers.push({
                kind: 'purchasingPower',
                countryId: anyCountry.id,
                mult: 0.85,
                until: state.month + 6,
                label: 'Weak currency'
            });
            push({
                kind: 'bad',
                title: `Currency slide in ${anyCountry.name}`,
                text: 'Buyers there tolerate lower prices for six months. Consider a local price tweak.',
                countryId: anyCountry.id
            });
            break;
        case 'pricewar': {
            const rivals = state.companies.filter((c) => !c.isPlayer && !c.bankrupt);
            if (!rivals.length) break;
            const rival = pick(state, rivals);
            const shared = mine.filter((id) => rival.markets[id].present);
            if (!shared.length) break;
            const where = COUNTRY_BY_ID[pick(state, shared)];
            const warMonths = lvl(player, 'legal') >= 2 ? 3 : 6;
            state.modifiers.push({
                kind: 'price',
                countryId: where.id,
                companyId: rival.id,
                mult: 0.85,
                until: state.month + warMonths,
                label: 'Price war'
            });
            push({
                kind: 'rival',
                title: `Price war in ${where.name}`,
                text: `${rival.name} cuts prices by 15% there for ${warMonths} months.`,
                countryId: where.id
            });
            break;
        }
        case 'recall': {
            // A litigation team (Legal level 2) halves what a recall costs.
            const legal = lvl(player, 'legal') >= 2 ? 0.5 : 1;
            const amount = Math.round(((300_000 + player.last.unitsSold * 25) * legal) / 10_000) * 10_000;
            state.pending = {
                id: 'recall',
                title: 'Battery defect reports',
                text: `Customers report overheating batteries in a recent production batch.${risk.reasons.length ? ` It was likelier because ${risk.reasons.join(' and ')}.` : ''} How do you respond?`,
                amount,
                options: [
                    {
                        label: `Recall the batch (${money(amount)})`,
                        desc: 'Costly, but the brand is protected.'
                    },
                    {
                        label: 'Deny and ride it out',
                        desc: 'Free today. Product appeal −6 and awareness sours everywhere.'
                    }
                ]
            };
            break;
        }
        case 'retailer': {
            const retailFee = Math.round((60_000 + myCountry.marketSize * 8) / 10_000) * 10_000;
            state.pending = {
                id: 'retailer',
                title: `Retail chain offer in ${myCountry.name}`,
                text: `A national chain in ${myCountry.name} will stock your product in every store, for a listing fee.`,
                countryId: myCountry.id,
                amount: retailFee,
                options: [
                    {
                        label: `Pay the listing fee (${money(retailFee)})`,
                        desc: 'Reach +15 points there, straight away.'
                    },
                    {
                        label: 'Decline',
                        desc: 'Keep the cash and let reach grow at its own pace.'
                    }
                ]
            };
            break;
        }
        case 'tradeshow': {
            const amount = 150_000 + mine.length * 50_000;
            state.pending = {
                id: 'tradeshow',
                title: 'Global mobile expo',
                text: 'The organisers offer you the keynote stage slot at this year’s biggest mobile expo.',
                amount,
                options: [
                    {
                        label: `Take the stage (${money(amount)})`,
                        desc: 'Awareness +5 points in every market you sell in.'
                    },
                    { label: 'Skip it', desc: 'Save the cash.' }
                ]
            };
            break;
        }
    }
}

export function resolveDecision(state: GameState, player: Company, option: number): string | null {
    const d = state.pending;
    if (!d) return 'Nothing to decide';
    if (d.id === 'verdict' || d.id === 'milestone') {
        // Already in the news: the pop-up only made sure it was seen.
        state.pending = null;
        return null;
    }
    const accept = option === 0;
    let title = d.title;
    let text = '';

    if (d.id === 'recall') {
        if (accept) {
            player.cash -= d.amount;
            player.monthSpend += d.amount;
            text = 'You recalled the batch. Customers noticed the quick response.';
        } else {
            player.product.baseAppeal = Math.max(20, player.product.baseAppeal - 6);
            for (const id of presentMarkets(player)) player.markets[id].awareness *= 0.9;
            text = 'You denied the problem. The story keeps circulating.';
        }
    } else if (d.id === 'officer_raise' || d.id === 'officer_offer') {
        text = resolveOfficerDecision(state, player, d, option);
    } else if (d.id === 'scrutiny' && d.source) {
        // The last option settles; the first contests.
        text = resolveCase(player, d.source, d.amount, !accept, d.title, d.countryId);
    } else if (d.id === 'retailer' && d.countryId) {
        const pos = player.markets[d.countryId];
        if (accept) {
            player.cash -= d.amount;
            player.monthSpend += d.amount;
            pos.reach = Math.min(0.95, pos.reach + 0.15);
            text = `Deal signed. Reach is now ${Math.round(pos.reach * 100)}%.`;
        } else {
            text = 'You declined the retail deal.';
        }
    } else if (d.id === 'tradeshow') {
        if (accept) {
            player.cash -= d.amount;
            player.monthSpend += d.amount;
            for (const id of presentMarkets(player)) {
                const pos = player.markets[id];
                pos.awareness = Math.min(0.97, pos.awareness + 0.05);
            }
            text = 'Your keynote made headlines. Awareness is up everywhere you sell.';
        } else {
            title = 'Expo skipped';
            text = 'You sat this one out.';
        }
    }

    state.log.push({
        month: state.month,
        kind: 'info',
        title,
        text,
        countryId: d.countryId
    });
    state.pending = null;
    return null;
}
