import { RULES } from '../industries/consumer-electronics';
import { SCRUTINY_KINDS } from './scrutiny';
import { lvl, scrutinyBand } from './tracks';
import type { AdvisorWarning, Company, GameEvent, GameState, WarningKind } from './types';

const A = RULES.advisor;

interface Check {
    kind: WarningKind;
    /** Short name for the list of open problems, and the screen that fixes it. */
    label: string;
    panel: AdvisorWarning['panel'];
    /** Months the problem must go unaddressed before the board steps in. */
    patience: number;
    /** True while the problem is present and nothing is being done about it. */
    ignored(state: GameState, p: Company): boolean;
    build(state: GameState, p: Company, months: number): Omit<AdvisorWarning, 'kind' | 'number'>;
}

const money = (n: number) => (Math.abs(n) >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : `$${Math.round(n / 1000)}k`);
const building = (p: Company, id: string) => p.active.some((a) => a.defId === id);

/** In priority order: when several are due in the same month, the first one is shown. */
const CHECKS: Check[] = [
    {
        kind: 'finance',
        label: 'Losing money',
        panel: 'report',
        patience: A.financeMonths,
        // A start-up is expected to lose money at first: the board only counts losses after that.
        ignored: (s, p) => p.last.profit < 0 && s.month > A.startupMonths,
        build: (_s, p, months) => ({
            title: 'The company keeps losing money',
            text: `You have lost money ${months} months in a row (${money(p.last.profit)} last month). Cash is ${money(p.cash)} and debt is ${money(p.debt)}. Raise prices, trim department budgets, or fix the costs behind it before the bank stops lending.`,
            panel: 'report',
            action: 'Open dashboard'
        })
    },
    {
        kind: 'scrutiny',
        label: 'Scrutiny ignored',
        panel: 'governance',
        patience: A.scrutinyMonths,
        ignored: (_s, p) =>
            SCRUTINY_KINDS.some((k) => scrutinyBand(p, k.id) >= 2 && lvl(p, k.track) < 3 && !building(p, k.track)),
        build: (_s, p, months) => {
            const worst = [...SCRUTINY_KINDS].sort((a, b) => p.scrutiny[b.id] - p.scrutiny[a.id])[0];
            return {
                title: `${worst.name} are closing in`,
                text: `Scrutiny from ${worst.name.toLowerCase()} has been at ${Math.round(p.scrutiny[worst.id])} or above the action line for ${months} months: ${worst.action.toLowerCase()}, and fines keep coming. Each ${worst.track} level in Governance cuts the pressure by a quarter.`,
                panel: 'governance',
                action: 'Open Governance'
            };
        }
    },
    {
        kind: 'capacity',
        label: 'Sold out: buyers turned away',
        panel: 'operations',
        patience: A.capacityMonths,
        ignored: (_s, p) =>
            p.last.unitsDemanded > p.last.unitsSold * A.shortfall && !building(p, 'factory') && !building(p, 'line'),
        build: (_s, p, months) => ({
            title: 'Customers are being turned away',
            text: `For ${months} months buyers have wanted far more phones than you can build: ${p.last.unitsDemanded.toLocaleString('en-US')} wanted last month, ${p.last.unitsSold.toLocaleString('en-US')} sold. Every Growth upgrade is wasted while you are sold out. Expand capacity, or raise prices.`,
            panel: 'operations',
            action: 'Open Operations'
        })
    },
    {
        kind: 'maturity',
        label: 'Your phone is ageing',
        panel: 'product',
        patience: 1,
        ignored: (_s, p) => p.product.ageMonths >= A.productAge && !building(p, 'nextgen'),
        build: (_s, p) => ({
            title: 'Your phone is showing its age',
            text: `Generation ${p.product.generation} is ${Math.round(p.product.ageMonths)} months old and its appeal is fading a little more every month. Rivals with newer phones will take your buyers. Start the next generation in Engineering.`,
            panel: 'product',
            action: 'Open Engineering'
        })
    },
    {
        kind: 'advertising',
        label: 'Advertising on hold',
        panel: 'budget',
        patience: A.advertisingMonths,
        ignored: (_s, p) => p.marketingPaused,
        build: (_s, _p, months) => ({
            title: 'Advertising has gone dark',
            text: `Advertising has been on hold for ${months} months because the Marketing fund cannot cover its upkeep. Awareness is fading in every market. Give Marketing a bigger share of gross margin.`,
            panel: 'budget',
            action: 'Adjust budgets'
        })
    }
];

/** Problems being ignored right now: how long each has run, and whether the board has already warned about it. */
export function openProblems(state: GameState) {
    const adv = state.advisor;
    return CHECKS.filter((c) => (adv.streaks[c.kind] ?? 0) > 0).map((c) => {
        const months = adv.streaks[c.kind] ?? 0;
        const warned = adv.fired.includes(c.kind);
        return {
            kind: c.kind,
            label: c.label,
            panel: c.panel,
            months,
            warned,
            patience: c.patience,
            /** Months until the board steps in, or null if it already has or has no warnings left. */
            left:
                warned || adv.fired.length >= A.maxWarnings
                    ? null
                    : Math.max(1, c.patience - months, A.quietMonths - state.month)
        };
    });
}

/**
 * The board steps in when a problem has been ignored for a long time. Each kind of warning is
 * given once, and there are at most a few per game, so a warning is worth stopping for.
 */
export function checkAdvisor(state: GameState, p: Company, events: GameEvent[]): void {
    const adv = state.advisor;
    for (const c of CHECKS) adv.streaks[c.kind] = c.ignored(state, p) ? (adv.streaks[c.kind] ?? 0) + 1 : 0;
    if (state.month < A.quietMonths || adv.fired.length >= A.maxWarnings || state.warning || state.pending) return;

    const due = CHECKS.find((c) => !adv.fired.includes(c.kind) && (adv.streaks[c.kind] ?? 0) >= c.patience);
    if (!due) return;
    adv.fired.push(due.kind);
    state.warning = {
        kind: due.kind,
        number: adv.fired.length,
        ...due.build(state, p, adv.streaks[due.kind] ?? 0)
    };
    events.push({
        month: state.month,
        kind: 'bad',
        title: `Board warning: ${state.warning.title}`,
        text: state.warning.text
    });
}
