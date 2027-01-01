import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { nextRandom, pick } from './random';
import type {
    Candidate,
    Company,
    Dept,
    GameEvent,
    GameState,
    Officer,
    OfficerTrait,
    PayLevel,
    PendingDecision,
    Seat
} from './types';

/**
 * Chief officers. Each department is opened by hiring its chief from a shortlist of three. A chief
 * brings one trait that helps the department, is paid a salary that follows the market for a company
 * of this size, and stays as long as they are happy to: pay, results and how the department is treated
 * move their loyalty, and a restless officer asks for more or gets an offer from a rival.
 */
const O = RULES.officers;
const DEPT_ORDER: Seat[] = ['growth', 'product', 'operations', 'legal', 'governance'];

/**
 * The seat that has to be filled for work to start, which is also the fund that pays for it: a department's own chief, except in Governance,
 * where the CLO runs Compliance, Legal and the team, and the CFO runs Audit.
 */
export function seatOf(dept: Dept, trackId?: string): Seat {
    if (dept !== 'governance') return dept;
    return trackId === 'audit' ? 'governance' : 'legal';
}

export const ROLES: Record<Seat, { title: string; name: string; dept: string }> = {
    growth: { title: 'CMO', name: 'Chief Marketing Officer', dept: 'Marketing' },
    product: { title: 'CTO', name: 'Chief Technology Officer', dept: 'Engineering' },
    operations: { title: 'COO', name: 'Chief Operating Officer', dept: 'Operations' },
    legal: { title: 'CLO', name: 'Chief Legal Officer', dept: 'Legal' },
    governance: { title: 'CFO', name: 'Chief Financial Officer', dept: 'Finance' }
};

const pc = (n: number) => `${Math.round(n * 1000) / 10}%`;

/** What each trait is called and what it does at a given strength. The sizes used by the engine are in `traitValue`. */
export const TRAITS: Record<OfficerTrait, { dept: Seat; name: string; effect: (s: number) => string }> = {
    brand: { dept: 'growth', name: 'Brand builder', effect: (s) => `Awareness builds ${pc(s)} faster in every region` },
    channels: {
        dept: 'growth',
        name: 'Channel dealmaker',
        effect: (s) => `Reach grows ${pc(s)} faster in every region`
    },
    lean_ads: { dept: 'growth', name: 'Lean operator', effect: (s) => `Advertising costs ${pc(s)} less to run` },
    design: {
        dept: 'product',
        name: 'Design lead',
        effect: (s) => `Each new generation launches with ${Math.round(s * 30)} more appeal`
    },
    shipper: { dept: 'product', name: 'Fast shipper', effect: (s) => `Engineering projects are ${pc(s)} smaller jobs` },
    platform: { dept: 'product', name: 'Platform thinker', effect: (s) => `The phone ages ${pc(s)} more slowly` },
    cost: { dept: 'operations', name: 'Cost cutter', effect: (s) => `Each phone costs ${pc(s / 2)} less to make` },
    scaler: { dept: 'operations', name: 'Scaler', effect: (s) => `Factories and lines cost ${pc(s)} less to build` },
    logistics: {
        dept: 'operations',
        name: 'Logistics expert',
        effect: (s) => `Shipping between regions costs ${pc(s * 2)} less`
    },
    banker: {
        dept: 'governance',
        name: 'Banker',
        effect: (s) => `Interest ${pc(s / 5)} points lower and a credit line ${pc(s)} bigger`
    },
    collector: {
        dept: 'governance',
        name: 'Tight collector',
        effect: (s) => `Customers pay ${pc(s)} of what they owe sooner each month`
    },
    litigator: {
        dept: 'legal',
        name: 'Courtroom fighter',
        effect: (s) => `Your chance of winning a contested case is ${pc(s)} points higher`
    },
    negotiator: {
        dept: 'legal',
        name: 'Dealmaker',
        effect: (s) => `Settlements cost ${pc(s * 2)} less`
    },
    compliance: {
        dept: 'legal',
        name: 'Compliance veteran',
        effect: (s) => `Scrutiny pressure is ${pc(s)} lower`
    },
    investor: {
        dept: 'governance',
        name: 'Investor favourite',
        effect: (s) => `The share price trades ${pc(s / 2)} higher`
    }
};
const TRAITS_OF = (dept: Seat) => (Object.keys(TRAITS) as OfficerTrait[]).filter((t) => TRAITS[t].dept === dept);

export function officerOf(company: Company, dept: Seat): Officer | undefined {
    return company.officers?.[dept];
}

/**
 * The strength of a trait the company's officers bring right now: 0 without that officer, while a new
 * one is still settling in, and for rivals.
 */
export function boost(company: Company, trait: OfficerTrait): number {
    const o = officerOf(company, TRAITS[trait].dept);
    return o && o.trait === trait && o.onboarding <= 0 ? o.strength : 0;
}

// --- Pay ---

/** What a chief officer costs a company of this size each month, before the person's own standing. */
export function marketRate(company: Company): number {
    const annual = Math.max(0, company.last.revenue) * 12;
    return O.basePayPerMonth * Math.sqrt(1 + (3 * annual) / O.payDoublesAtAnnualRevenue);
}
const round = (n: number) => Math.round(n / 500) * 500;

export function salaryAt(company: Company, rate: number, pay: PayLevel): number {
    return round(marketRate(company) * rate * O.payLevels[pay]);
}
export function officerSalary(company: Company, dept: Seat): number {
    const o = officerOf(company, dept);
    return o ? salaryAt(company, o.rate, o.pay) : 0;
}
/** One-off fee for hiring a candidate. */
export function signingFee(company: Company, c: Candidate): number {
    return salaryAt(company, c.rate, 'market') * O.signingMonths;
}

// --- Hiring ---

/** A fresh shortlist of three for one seat: one of each standing, each with a different trait. */
export function shortlist(state: GameState, company: Company, dept: Seat): void {
    const traits = TRAITS_OF(dept);
    // Shuffle the traits so the star is not always the same kind of person.
    for (let i = traits.length - 1; i > 0; i--) {
        const j = Math.floor(nextRandom(state) * (i + 1));
        [traits[i], traits[j]] = [traits[j], traits[i]];
    }
    const taken = new Set<string>();
    for (const d of DEPT_ORDER) {
        const o = officerOf(company, d);
        if (o) taken.add(o.name);
        for (const c of company.candidates[d] ?? []) if (d !== dept) taken.add(c.name);
    }
    // Candidates come from the region the company is headquartered in.
    const names: Record<string, string[]> = O.names;
    const pool = names[company.homeId] ?? Object.values(names).flat();
    company.candidates[dept] = O.tiers.map((tier, i) => {
        let name = pick(state, pool);
        for (let n = 0; n < 40 && taken.has(name); n++) name = pick(state, pool);
        taken.add(name);
        return { name, trait: traits[i % traits.length], tier: i, strength: tier.strength, rate: tier.pay };
    });
}

export function openShortlists(state: GameState, company: Company): void {
    for (const d of DEPT_ORDER) if (!officerOf(company, d)) shortlist(state, company, d);
}

/** How a blocker starts when a department has no chief. */
export const VACANT = 'No';
export function vacancyBlocker(company: Company, dept: Seat): string | null {
    if (!company.isPlayer || officerOf(company, dept)) return null;
    return `No ${ROLES[dept].title}: hire one to run ${ROLES[dept].dept}`;
}

/** The chief officers' seats nobody sits in, in the order they are listed. */
export function emptySeats(company: Company): Seat[] {
    return DEPT_ORDER.filter((seat) => !officerOf(company, seat));
}

export function hireOfficerBlocker(company: Company, dept: Seat, index: number): string | null {
    if (officerOf(company, dept)) return `You already have a ${ROLES[dept].title}`;
    const c = company.candidates[dept]?.[index];
    if (!c) return 'No such candidate';
    const fee = signingFee(company, c);
    if (fee > budgetLeft(company, dept))
        return `Over budget: the signing fee is $${Math.round(fee / 1000)}k and the fund has $${Math.round(budgetLeft(company, dept) / 1000)}k`;
    if (company.cash < fee) return 'Not enough cash';
    return null;
}

export function hireOfficer(state: GameState, company: Company, dept: Seat, index: number): string | null {
    const blocker = hireOfficerBlocker(company, dept, index);
    if (blocker) return blocker;
    const c = company.candidates[dept]![index];
    const fee = signingFee(company, c);
    company.cash -= fee;
    company.monthSpend += fee;
    spendFrom(company, dept, fee);
    company.officers[dept] = {
        name: c.name,
        trait: c.trait,
        tier: c.tier,
        strength: c.strength,
        rate: c.rate,
        pay: 'market',
        loyalty: O.loyalty.start,
        since: state.month,
        // The founding team starts work at once; a replacement needs time to find their feet.
        onboarding: state.month === 0 ? 0 : O.onboardingMonths,
        low: 0
    };
    delete company.candidates[dept];
    state.log.push({
        month: state.month,
        kind: 'good',
        cat: 'gossip',
        title: `${c.name} joins as ${ROLES[dept].title}`,
        text: `${TRAITS[c.trait].name}: ${TRAITS[c.trait].effect(c.strength).toLowerCase()}.`
    });
    return null;
}

export function setOfficerPay(company: Company, dept: Seat, pay: PayLevel): string | null {
    const o = officerOf(company, dept);
    if (!o) return `There is no ${ROLES[dept].title}`;
    if (!(pay in O.payLevels)) return 'Unknown pay level';
    if (o.pay === pay) return null;
    // A pay cut is felt at once; a raise earns loyalty month by month.
    if (O.payLevels[pay] < O.payLevels[o.pay]) o.loyalty = clamp(o.loyalty + O.loyalty.payCut);
    o.pay = pay;
    return null;
}

/** Laying people off in a department unsettles its chief. */
export function noteLayoff(company: Company, dept: Seat): void {
    const o = officerOf(company, dept);
    if (o) o.loyalty = clamp(o.loyalty + O.loyalty.layoff);
}

// --- Loyalty ---

const clamp = (n: number) => Math.max(0, Math.min(100, n));
export const LOYALTY_MOODS = [
    { from: 75, name: 'Committed', tone: 'good' },
    { from: 50, name: 'Content', tone: 'neutral' },
    { from: 30, name: 'Restless', tone: 'warn' },
    { from: 0, name: 'Looking around', tone: 'bad' }
] as const;
export function loyaltyMood(loyalty: number) {
    return LOYALTY_MOODS.find((m) => loyalty >= m.from) ?? LOYALTY_MOODS[LOYALTY_MOODS.length - 1];
}

/** What moves an officer's loyalty this month, for the engine and for showing the player why. */
export function loyaltyFactors(state: GameState, company: Company, dept: Seat): { label: string; value: number }[] {
    const o = officerOf(company, dept);
    if (!o) return [];
    const L = O.loyalty;
    const out = [
        o.pay === 'below'
            ? { label: 'Paid below market', value: L.payBelow }
            : o.pay === 'above'
              ? { label: 'Paid above market', value: L.payAbove }
              : { label: 'Paid at market', value: L.payMarket },
        company.last.profit > 0
            ? { label: 'The company is profitable', value: L.profit }
            : { label: 'The company is losing money', value: L.loss }
    ];
    if (company.funds[dept] < 0) out.push({ label: 'Their budget is overdrawn', value: L.fundOverdrawn });
    if (state.board.sentiment < 30) out.push({ label: 'The board is unhappy', value: L.boardUnhappy });
    return out;
}

function leave(state: GameState, company: Company, dept: Seat, events: GameEvent[], poached: boolean): string {
    const o = officerOf(company, dept)!;
    delete company.officers[dept];
    shortlist(state, company, dept);
    state.board.sentiment = Math.max(0, state.board.sentiment - O.departure.boardPenalty);
    let text = `${o.name} has left. ${ROLES[dept].dept} keeps running, but nothing new can start there until you hire a new ${ROLES[dept].title}.`;
    const rivals = state.companies.filter((c) => !c.isPlayer && !c.bankrupt);
    if (poached && rivals.length) {
        const rival = pick(state, rivals);
        rival.poached = { dept, until: state.month + O.departure.rivalBoostMonths };
        text = `${o.name} has joined ${rival.name}, which will sell a little better for the next ${O.departure.rivalBoostMonths / 12} years. ${ROLES[dept].dept} keeps running, but nothing new can start there until you hire a new ${ROLES[dept].title}.`;
    }
    events.push({ month: state.month, kind: 'bad', title: `Your ${ROLES[dept].title} has left`, text });
    return text;
}

/** Month close: loyalty drifts, new officers settle in, the unhappiest may resign, and at most one asks for something. */
export function updateOfficers(state: GameState, company: Company, events: GameEvent[]): void {
    const E = O.events;
    for (const dept of DEPT_ORDER) {
        const o = officerOf(company, dept);
        // An empty seat always has a shortlist, including a seat added since the game was saved.
        if (!o && !company.candidates[dept]) shortlist(state, company, dept);
        if (!o) continue;
        if (o.onboarding > 0) o.onboarding -= 1;
        o.loyalty = clamp(o.loyalty + loyaltyFactors(state, company, dept).reduce((sum, f) => sum + f.value, 0));
        o.low = o.loyalty <= E.resignBelow ? o.low + 1 : 0;
        if (o.low >= E.resignMonths) leave(state, company, dept, events, false);
    }
    if (state.pending || state.month < E.quietMonths) return;
    if (state.month - company.officerEvent < E.monthsBetween) return;

    // An outside offer comes to the least loyal officer; otherwise someone who has earned it asks for a raise.
    const seated = DEPT_ORDER.filter((d) => officerOf(company, d));
    const restless = seated
        .filter((d) => officerOf(company, d)!.loyalty < E.restlessBelow)
        .sort((a, b) => officerOf(company, a)!.loyalty - officerOf(company, b)!.loyalty)[0];
    if (restless && nextRandom(state) < E.offerChance) {
        state.pending = offerDecision(company, restless);
        company.officerEvent = state.month;
        return;
    }
    const deserving = seated.filter((d) => {
        const o = officerOf(company, d)!;
        // Nobody reopens their contract in their first year in the seat.
        if (state.month - o.since < E.raiseAfterTenure) return false;
        return o.pay !== 'above' && (o.pay === 'below' || company.profitStreak >= E.raiseAfterProfitMonths);
    });
    if (deserving.length && nextRandom(state) < E.raiseChance) {
        state.pending = raiseDecision(company, pick(state, deserving));
        company.officerEvent = state.month;
    }
}

const k = (n: number) => `$${Math.round(n / 1000).toLocaleString('en-US')}k`;
const up = (pay: PayLevel): PayLevel => (pay === 'below' ? 'market' : 'above');
const PAY_NAMES: Record<PayLevel, string> = { below: 'below market', market: 'at market', above: 'above market' };

function raiseDecision(company: Company, dept: Seat): PendingDecision {
    const o = officerOf(company, dept)!;
    const now = officerSalary(company, dept);
    const next = salaryAt(company, o.rate, up(o.pay));
    const bonus = now * O.events.bonusMonths;
    return {
        id: 'officer_raise',
        dept,
        title: `Your ${ROLES[dept].title} wants to renegotiate`,
        text: `${o.name} is paid ${k(now)} a month, ${PAY_NAMES[o.pay]}, and says the company's results justify more.`,
        amount: bonus,
        options: [
            {
                label: `Agree: pay ${PAY_NAMES[up(o.pay)]} (${k(next)}/mo)`,
                desc: `${k(next - now)} more every month. Loyalty rises.`
            },
            { label: `Offer a one-off bonus (${k(bonus)})`, desc: 'Cheaper over time. Loyalty rises, but less.' },
            { label: 'Refuse', desc: 'Costs nothing. Loyalty falls sharply.' }
        ]
    };
}

/** Chance that a bonus alone keeps an officer who has another offer. */
export function counterChance(loyalty: number): number {
    return Math.max(0.1, Math.min(0.9, loyalty / 60));
}

function offerDecision(company: Company, dept: Seat): PendingDecision {
    const o = officerOf(company, dept)!;
    const now = officerSalary(company, dept);
    const top = salaryAt(company, o.rate, 'above');
    const bonus = now * O.events.bonusMonths;
    const match =
        o.pay === 'above'
            ? { label: `Match it with a retention bonus (${k(bonus * 2)})`, desc: 'They stay. Loyalty rises a lot.' }
            : {
                  label: `Match it: pay above market (${k(top)}/mo)`,
                  desc: `${k(top - now)} more every month. They stay.`
              };
    return {
        id: 'officer_offer',
        dept,
        title: `Your ${ROLES[dept].title} has another offer`,
        text: `${o.name} has been approached by a rival. They are ${loyaltyMood(o.loyalty).name.toLowerCase()} and will go unless you act.`,
        amount: bonus,
        options: [
            match,
            {
                label: `Counter with a bonus (${k(bonus)})`,
                desc: `About a ${Math.round(counterChance(o.loyalty) * 100)}% chance they stay. The bonus is paid only if they do.`
            },
            { label: 'Let them go', desc: `They join a rival. You will need a new ${ROLES[dept].title}.` }
        ]
    };
}

/** Apply the player's answer to an officer decision. Returns the news text. */
export function resolveOfficerDecision(state: GameState, company: Company, d: PendingDecision, option: number): string {
    const dept = d.dept!;
    const o = officerOf(company, dept);
    if (!o) return 'The seat is already empty.';
    const E = O.events;
    const pay = (amount: number) => {
        company.cash -= amount;
        company.monthSpend += amount;
    };
    if (d.id === 'officer_raise') {
        if (option === 0) {
            o.pay = up(o.pay);
            o.loyalty = clamp(o.loyalty + E.raiseLoyalty);
            return `${o.name} is now paid ${PAY_NAMES[o.pay]}.`;
        }
        if (option === 1) {
            pay(d.amount);
            o.loyalty = clamp(o.loyalty + E.bonusLoyalty);
            return `${o.name} accepted a ${k(d.amount)} bonus.`;
        }
        o.loyalty = clamp(o.loyalty + E.refuseLoyalty);
        return `You turned ${o.name} down. They are ${loyaltyMood(o.loyalty).name.toLowerCase()}.`;
    }
    if (option === 0) {
        if (o.pay === 'above') pay(d.amount * 2);
        o.pay = 'above';
        o.loyalty = clamp(o.loyalty + E.matchLoyalty);
        return `${o.name} turned the rival down and stays.`;
    }
    if (option === 1 && nextRandom(state) < counterChance(o.loyalty)) {
        pay(d.amount);
        o.loyalty = clamp(o.loyalty + E.bonusLoyalty);
        return `${o.name} took the ${k(d.amount)} bonus and stays.`;
    }
    const events: GameEvent[] = [];
    const text = leave(state, company, dept, events, true);
    return option === 1 ? `The bonus was not enough. ${text}` : text;
}

/** A rival that hired one of the player's officers sells a little better for a while. */
export function poachBoost(state: GameState, company: Company): number {
    return company.poached && company.poached.until >= state.month ? 1 + O.departure.rivalBoost : 1;
}
