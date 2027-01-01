export type Dept = 'growth' | 'product' | 'operations' | 'governance';
/** One amount per fund. Legal and Finance each have their own; `governance` is the Finance fund. */
export type DeptBudgets = Record<Seat, number>;

export type PricePosition = 'budget' | 'standard' | 'premium';
export type MarketPhase = 'Entering' | 'Growing' | 'Established' | 'Saturated';

export interface CountryDef {
    /** Region id. */
    id: string;
    code: string;
    name: string;
    /** Regions next door: selling in one makes this market cheaper to open and better known. */
    neighbours: string[];
    /** Base demand in units per month at game start. */
    marketSize: number;
    /** Multiplier on the reference price customers tolerate. */
    purchasingPower: number;
    /** Annual demand growth rate. */
    growth: number;
}

/** Company-wide tracks: three levels each, bought in order. */
export type TrackId =
    | 'online_ads'
    | 'mass_media'
    | 'word_of_mouth'
    | 'retail'
    | 'distributors'
    | 'direct_store'
    | 'design'
    | 'performance'
    | 'os'
    | 'ecosystem'
    | 'nextgen'
    | 'cost_engineering'
    | 'emerging_ops'
    | 'hubs'
    | 'automation'
    | 'supply'
    | 'compliance'
    | 'legal'
    | 'audit';

export type InitiativeEffect = TrackId | 'capacity' | 'factory' | 'line' | 'entry';

export interface TrackLevel {
    name: string;
    /** What this level adds, when it differs from the track's general description. */
    desc: string;
    cost: number;
    duration: number;
    /** The crew this level is planned for, and the skill (index into the skill ladder) it needs. */
    people: number;
    skill: number;
}

export interface InitiativeDef {
    id: InitiativeEffect;
    dept: Dept;
    name: string;
    desc: string;
    scope: 'country' | 'global';
    /** Tracks only: heading the track is listed under, and its levels. */
    group?: string;
    levels?: TrackLevel[];
    baseCost: number;
    /** Months to complete with the planned crew, and that crew. */
    duration: number;
    people: number;
    skill: number;
    /** Extra cost per previous completion (fraction of base). */
    repeatScale?: number;
    maxTimes?: number;
    /** Effect lasts only while the project runs. */
    /** Initiatives (same scope key) that must be completed first. */
    requires?: InitiativeEffect[];
}

export type ScrutinyKind = 'regulators' | 'lawsuits' | 'auditors';

export interface MarketPosition {
    present: boolean;
    awareness: number;
    reach: number;
    price: number;
    /** Local price adjustment in 5% steps around the global positioning price. */
    priceOffset: number;
    /** Month the company started selling here. */
    enteredMonth: number;
    appealBonus: number;
    /** People here who own one of your phones (buyers, less those who have since replaced it). */
    owners: number;
    /** Awareness those owners added last month by word of mouth (0.01 = one point). */
    wordOfMouth: number;
    /** What decided demand here last month (the player's regions only). */
    drivers?: DemandDrivers;
    /** The player's plants here: factories, the lines in them, and the shifts they run. Capacity follows. */
    factories: number;
    lines: number;
    shifts: number;
    /** The player's factory in this region: monthly capacity, stock on hand and the demand it plans for. */
    capacity: number;
    inventory: number;
    forecast: number;
    /** The demand the last plan was made from, so the next one can follow the trend. */
    lastDemand?: number;
    /** Whether unmet demand here may be filled with stock shipped from the home region. */
    transfer: boolean;
    /** Last month: units made here, and units shipped in from the home region. */
    produced: number;
    shipped: number;
    /** Last month results. */
    demand: number;
    units: number;
    revenue: number;
    profit: number;
    share: number;
}

export interface ProductState {
    generation: number;
    baseAppeal: number;
    ageMonths: number;
    /** This generation was finished by a consulting firm: recalls are likelier while it is new. */
    rushed?: boolean;
}

export interface ActiveInitiative {
    uid: number;
    defId: InitiativeEffect;
    countryId?: string;
    /** Person-months of work left, and in total. */
    work: number;
    total: number;
    /** The crew the action is planned for. */
    people: number;
    /** The most people the CEO wants on it, when fewer than the planned crew; the rest stay free. */
    crew?: number;
    cost: number;
    /** A consulting firm has been brought in to speed this up; it can be done once. */
    firm?: boolean;
    /** The firm has spare capacity and is offering this much off its fee, for this many more months. */
    pitch?: { discount: number; left: number };
}

export interface MonthFinancials {
    revenue: number;
    cogs: number;
    opex: number;
    interest: number;
    profit: number;
    collections: number;
    productionCost: number;
    cashOpex: number;
    marketingCost: number;
    /** Salaries paid this month, included in cashOpex. */
    payroll: number;
    /** One-off fees paid to consulting firms this month, included in opex. */
    firms?: number;
    /** Consultants covering for teams that were too small, included in cashOpex. */
    consulting?: number;
    /** Idle fund money the departments spent on nothing in particular, included in cashOpex. */
    discretionary?: number;
    /** Freight paid to ship stock from the home region, included in cashOpex. */
    shipping: number;
    /** Unit-cost savings from local warehouses and assembly, realised when units sell. */
    localSavings: number;
    initiativeSpend: number;
    financing: number;
    unitsSold: number;
    unitsDemanded: number;
    production: number;
}

export interface Company {
    id: string;
    name: string;
    color: number;
    isPlayer: boolean;
    homeId: string;
    /** Country the headquarters is in (player only). Its region is the home market. */
    hq?: string;
    /** The player's own name, as chief executive. */
    ceo?: string;
    /** Lessons the CEO has learned, the one being studied, and the month each learned action is ready again. */
    ceoLessons?: { learned: string[]; studying?: { id: string; left: number }; ready: Record<string, number> };
    cash: number;
    debt: number;
    receivables: number;
    inventory: number;
    capacity: number;
    unitCost: number;
    collectionRate: number;
    /** Advertising is on hold (the Growth fund cannot cover its upkeep): its effect is suspended. */
    marketingPaused: boolean;
    pricePosition: PricePosition;
    /** Share of gross margin (0..1) paid into each department's fund every month. */
    budgetShare: DeptBudgets;
    /** What each department can spend right now; unspent funds carry over. */
    funds: DeptBudgets;
    /** Paid into each fund at the last month close. */
    lastFunded: DeptBudgets;
    /** Discretionary spending out of each fund last month. Absent in older saves. */
    leak?: DeptBudgets;
    /** Spent by each department since the start of the game. */
    spent: DeptBudgets;
    /** People in each team, keyed `dept@region` or `dept@hq` for the company-wide teams. */
    staff: Record<string, number>;
    /** Skill of each team (index into the skill ladder), and months left on a training in progress. */
    skill: Record<string, number>;
    training: Record<string, number>;
    /** The chief officer of each department; a department without one cannot start anything new. */
    officers: Partial<Record<Seat, Officer>>;
    /** The shortlist for each empty seat. */
    candidates: Partial<Record<Seat, Candidate[]>>;
    /** Month of the last renegotiation or outside offer. */
    officerEvent: number;
    /** A rival that hired one of the player's officers sells a little better until this month. */
    poached?: { dept: Seat; until: number };
    /**
     * Sales behind each team, smoothed over recent months (by region id, or `hq` for the whole company).
     * The people a team needs follow this, so a jump in sales raises the number gradually. Absent in older saves.
     */
    salesAvg?: Record<string, number>;
    /** Month closes each team has spent too small for the levels it holds; a level is lost when it runs out. */
    shortMonths: Record<string, number>;
    /** Generations this company's phone is behind the newest one on sale from anyone else. */
    genBehind: number;
    /** The month each memo subject was last raised, and each officer last wrote. Absent in older saves. */
    memos?: Record<string, number>;
    /** Cases waiting for an answer on the Legal docket. */
    claims?: Claim[];
    /** Consulting-firm fees paid since the last month close. */
    firmFees?: number;
    /** Months before each firm (by region and department) can take another job. */
    firmRest?: Record<string, number>;
    /** Levels a new phone generation set back, by track: each can be re-fitted to the new model at a discount. */
    refit: Partial<Record<InitiativeEffect, number>>;
    /** The month a regulator last brought a case in each region: one region is not hit twice in quick succession. */
    lastLocalCase: Record<string, number>;
    /** Long-term loans being repaid. Absent in older saves. */
    termLoans?: TermLoan[];
    /** Contested cases waiting for a ruling. */
    cases: CourtCase[];
    supplyResilience: number;
    /** Outside scrutiny, 0-100 each. Only the player is scrutinised. */
    scrutiny: Record<ScrutinyKind, number>;
    forecast: number;
    /** Rivals: the demand the last plan was made from. */
    lastWanted?: number;
    product: ProductState;
    markets: Record<string, MarketPosition>;
    active: ActiveInitiative[];
    completed: Record<string, number>;
    /** Cash movements recorded since the last month close. */
    monthSpend: number;
    monthFinancing: number;
    /** Non-cash inventory write-off to recognise at month close. */
    pendingWriteOff: number;
    last: MonthFinancials;
    profitStreak: number;
    bankrupt: boolean;
}

export interface Modifier {
    kind: 'demand' | 'unitCost' | 'purchasingPower' | 'price';
    countryId?: string;
    companyId?: string;
    mult: number;
    /** Last month (inclusive) the modifier applies. */
    until: number;
    label: string;
}

/** A chief officer's seat: one for each department, and a second in Governance for its legal side. */
export type Seat = Dept | 'legal';
export type PayLevel = 'below' | 'market' | 'above';
export type OfficerTrait =
    | 'brand'
    | 'channels'
    | 'lean_ads'
    | 'design'
    | 'shipper'
    | 'platform'
    | 'litigator'
    | 'negotiator'
    | 'collector'
    | 'cost'
    | 'scaler'
    | 'logistics'
    | 'banker'
    | 'compliance'
    | 'investor';

/** Someone on a shortlist for a chief officer's seat. */
export interface Candidate {
    name: string;
    trait: OfficerTrait;
    /** Standing: 0 rising talent, 1 experienced, 2 industry star. */
    tier: number;
    /** How strong the trait is, as a fraction. */
    strength: number;
    /** Pay relative to the market rate for a company this size. */
    rate: number;
}

/** A chief officer in their seat. */
export interface Officer extends Candidate {
    pay: PayLevel;
    /** 0 to 100: how happy they are to stay. */
    loyalty: number;
    /** Month they joined. */
    since: number;
    /** Months before their trait takes effect. */
    onboarding: number;
    /** Month closes in a row with loyalty at rock bottom. */
    low: number;
}

/** A long-term loan: repaid in equal monthly parts at a rate fixed when it was signed. */
export interface TermLoan {
    principal: number;
    /** Principal repaid each month. */
    payment: number;
    rate: number;
    /** Months left. */
    left: number;
}

/** A case the company chose to contest, waiting for its ruling. */
export interface CourtCase {
    kind: ScrutinyKind;
    /** For a regulator's case: the region it was brought in. */
    countryId?: string;
    title: string;
    /** What settling would have cost; losing costs a multiple of it. */
    amount: number;
    /** An ordinary case from the docket: its ruling goes to the news without stopping the game. */
    quiet?: boolean;
    /** It was a major case: its ruling is a legal memo, not news. */
    major?: boolean;
    /** Month closes until the ruling, and how long the case runs in all. */
    left: number;
    total: number;
}

/** A case waiting on the Legal docket for the player to settle or contest it. */
export interface Claim {
    uid: number;
    kind: ScrutinyKind;
    countryId?: string;
    /** A lawsuit against the whole company: the region it was filed in, for show only. */
    venue?: string;
    title: string;
    text: string;
    /** What settling costs. */
    amount: number;
    /** Button labels for contesting and settling. */
    fight: string;
    settle: string;
    /** Month closes left to answer, and how long it was given. Unanswered, it is settled. */
    left: number;
    total: number;
    /** A case big enough to take a real bite out of the cash. */
    major?: boolean;
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export interface PendingDecision {
    /** A `verdict` only reports how a contested case ended: there is nothing to choose. */
    id: 'recall' | 'retailer' | 'tradeshow' | 'scrutiny' | 'verdict' | 'milestone' | 'officer_raise' | 'officer_offer';
    /** Month it was raised: left waiting on the dashboard, it is settled for you after a while. */
    since?: number;
    /** For officer decisions: whose seat. */
    dept?: Seat;
    /** For scrutiny cases: who brought it. */
    source?: ScrutinyKind;
    title: string;
    text: string;
    countryId?: string;
    amount: number;
    options: { label: string; desc: string }[];
}

export type WarningKind = 'finance' | 'scrutiny' | 'capacity' | 'maturity' | 'advertising';

/** A pop-up from the board about a problem that has been ignored for a long time. */
export interface AdvisorWarning {
    kind: WarningKind;
    /** 1-based count of warnings given this game. */
    number: number;
    title: string;
    text: string;
    /** Screen the warning's button opens. */
    panel: Dept | 'finance' | 'report' | 'budget';
    action: string;
}

/** Where a piece of news comes from: the board, talk inside the company, the outside world, or the lawyers. */
export type NewsCat = 'board' | 'memo' | 'gossip' | 'external' | 'legal';

/** The screen a memo's button opens. */
export interface MemoLink {
    panel: Dept | 'finance' | 'budget' | 'report' | 'projects' | 'news';
    region?: string;
    tile?: string;
    label: string;
}

export interface GameEvent {
    month: number;
    kind: 'info' | 'good' | 'bad' | 'rival';
    /** Absent in older saves: see newsCat. */
    cat?: NewsCat;
    title: string;
    text: string;
    countryId?: string;
    /** An internal memo: who wrote it, and the screen that deals with it. */
    from?: string;
    go?: MemoLink;
    /** Figures a memo carries with it, as they stood when it was written: a name and a value a row. */
    rows?: { name: string; value: string; me?: boolean }[];
}

export interface HistoryPoint {
    cash: number;
    revenue: number;
    cogs: number;
    profit: number;
    /** Units the player sold in the month. */
    units: number;
    /** Share price at the month close. */
    price: number;
    shares: number[];
    /**
     * The player's supply and demand in each region sold in that month: units wanted, units sold
     * from the region's own factory, units shipped in from home, and the factory's capacity.
     */
    regions: Record<
        string,
        { demand: number; local: number; shipped: number; capacity: number; drivers?: DemandDrivers }
    >;
}

/**
 * Everything that decided the player's demand in one region in one month. Demand is
 * market × pull ÷ (pull + rivals + local brands), where pull = awareness × reach × appeal² ×
 * priceFactor × loyalty.
 */
export interface DemandDrivers {
    /** Phones bought in the region this month, by anyone. */
    market: number;
    awareness: number;
    reach: number;
    /** Product appeal against the reference phone (1 = on par). */
    appeal: number;
    /** Your price here, what buyers expect to pay, and the pull that ratio gives. */
    price: number;
    expected: number;
    priceFactor: number;
    loyalty: number;
    /** The rivals' combined pull, and each rival's price and pull. */
    rivals: number;
    rivalOffers: { name: string; price: number; pull: number }[];
}

export interface GameState {
    version: 30;
    seed: number;
    rng: number;
    month: number;
    nextUid: number;
    companies: Company[];
    /** Total market demand per country last month. */
    demand: Record<string, number>;
    modifiers: Modifier[];
    pending: PendingDecision | null;
    /** The fiscal year whose books are being closed, and the month they will be. */
    books?: { year: number; due: number };
    /** The last fiscal year closed: when, and how many months after the year ended. */
    closed?: { year: number; month: number; took: number };
    /** Board warning waiting to be acknowledged, and the record of those already given. */
    warning: AdvisorWarning | null;
    advisor: { fired: WarningKind[]; streaks: Partial<Record<WarningKind, number>> };
    /** How happy the board is with the CEO (0-100) and how many months in a row it has been furious. */
    board: { sentiment: number; furiousMonths: number };
    /** The player's stock: private until the IPO. `above` counts months in a row at or above the target. */
    stock: {
        price: number;
        shares: number;
        public: boolean;
        ipoMonth: number | null;
        dividends: number;
        /** The month new shares were last sold to investors. Absent until the first raise. */
        lastRaise?: number;
        above: number;
        /** Share price milestones reached so far. Absent until the first. */
        milestones?: number;
        /** Months in a row the price has sat on its floor. */
        floor: number;
    };
    /** Months in a row rivals have held nearly all sales among the companies. */
    squeezed: number;
    /** Day one: the player has not set the department budgets yet. */
    budgetDue: boolean;
    log: GameEvent[];
    history: HistoryPoint[];
    /** How much of strong play the board expects of the share price. Absent in older saves: normal. */
    difficulty?: Difficulty;
    status: 'playing' | 'won' | 'lost';
    endReason: string;
}

export type GameCommand =
    | { type: 'startInitiative'; defId: InitiativeEffect; countryId?: string; crew?: number }
    | { type: 'setCrew'; uid: number; crew: number }
    | { type: 'hireFirm'; uid: number }
    | { type: 'cancelInitiative'; uid: number }
    | { type: 'answerClaim'; uid: number; settle: boolean }
    | { type: 'setPricePosition'; position: PricePosition }
    | { type: 'setPriceOffset'; countryId: string; offset: number }
    | { type: 'setBudgets'; shares: DeptBudgets; start?: DeptBudgets }
    | { type: 'moveFunds'; dept: Seat; amount: number }
    | { type: 'loan'; amount: number }
    | { type: 'repay'; amount: number }
    | { type: 'termLoan'; amount: number }
    | { type: 'raiseEquity'; size: number }
    | { type: 'hire'; team: string; steps?: number; people?: number }
    | { type: 'layOff'; team: string; steps?: number; people?: number }
    | { type: 'train'; team: string }
    | { type: 'hireOfficer'; dept: Seat; index: number }
    | { type: 'setOfficerPay'; dept: Seat; pay: PayLevel }
    | { type: 'setTransfer'; countryId: string; on: boolean }
    | { type: 'setShifts'; countryId: string; shifts: number }
    | { type: 'launchIpo' }
    | { type: 'payDividend'; amount: number }
    | { type: 'resolveDecision'; option: number }
    | { type: 'ceoStudy'; lesson: string }
    | { type: 'ceoAct'; lesson: string }
    | { type: 'dismissWarning' };

export interface CommandResult {
    state: GameState;
    ok: boolean;
    error?: string;
}

export interface TickResult {
    state: GameState;
    events: GameEvent[];
}
