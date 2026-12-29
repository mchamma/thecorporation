export type Dept = 'growth' | 'product' | 'operations' | 'governance';
export type DeptBudgets = Record<Dept, number>;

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

export type InitiativeEffect =
    | TrackId
    | 'capacity'
    | 'entry'
    | 'advertising'
    | 'brand_partner'
    | 'trade_promo'
    | 'flagship'
    | 'localization'
    | 'service_centre'
    | 'warehouse'
    | 'assembly'
    | 'tax_deal'
    | 'customer_finance';

export interface TrackLevel {
    name: string;
    /** What this level adds, when it differs from the track's general description. */
    desc: string;
    cost: number;
    duration: number;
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
    /** Months to complete. */
    duration: number;
    /** Extra cost per previous completion (fraction of base). */
    repeatScale?: number;
    maxTimes?: number;
    /** Effect lasts only while the project runs. */
    temporary?: boolean;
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
}

export interface ActiveInitiative {
    uid: number;
    defId: InitiativeEffect;
    countryId?: string;
    monthsLeft: number;
    total: number;
    cost: number;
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
    /** Spent by each department since the start of the game. */
    spent: DeptBudgets;
    supplyResilience: number;
    /** Outside scrutiny, 0-100 each. Only the player is scrutinised. */
    scrutiny: Record<ScrutinyKind, number>;
    forecast: number;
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

export interface PendingDecision {
    id: 'recall' | 'retailer' | 'tradeshow';
    title: string;
    text: string;
    countryId?: string;
    amount: number;
    options: { label: string; desc: string }[];
}

export interface GameEvent {
    month: number;
    kind: 'info' | 'good' | 'bad' | 'rival';
    title: string;
    text: string;
    countryId?: string;
}

export interface HistoryPoint {
    cash: number;
    revenue: number;
    profit: number;
    shares: number[];
}

export interface GameState {
    version: 7;
    seed: number;
    rng: number;
    month: number;
    nextUid: number;
    companies: Company[];
    /** Total market demand per country last month. */
    demand: Record<string, number>;
    modifiers: Modifier[];
    pending: PendingDecision | null;
    /** Day one: the player has not set the department budgets yet. */
    budgetDue: boolean;
    log: GameEvent[];
    history: HistoryPoint[];
    status: 'playing' | 'won' | 'lost';
    endReason: string;
}

export type GameCommand =
    | { type: 'startInitiative'; defId: InitiativeEffect; countryId?: string }
    | { type: 'setPricePosition'; position: PricePosition }
    | { type: 'setPriceOffset'; countryId: string; offset: number }
    | { type: 'setBudgets'; shares: DeptBudgets }
    | { type: 'loan'; amount: number }
    | { type: 'repay'; amount: number }
    | { type: 'resolveDecision'; option: number };

export interface CommandResult {
    state: GameState;
    ok: boolean;
    error?: string;
}

export interface TickResult {
    state: GameState;
    events: GameEvent[];
}
