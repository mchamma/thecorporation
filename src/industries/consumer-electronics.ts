/** Tunable rules for the smartphone industry. All money is fictional USD in whole dollars. */
export const RULES = {
    totalMonths: 120,
    refPrice: 400,
    /** Weight of local brands and non-consumption in every market. */
    outsideOption: 0.9,
    priceElasticity: 2.5,
    maxPriceFactor: 2.5,
    appealRef: 60,

    startCash: 4_000_000,
    startCapacity: 5_000,
    startUnitCost: 240,
    startCollectionRate: 0.6,
    startAppeal: 58,
    homeAwareness: 0.4,
    homeReach: 0.5,

    hqOverhead: 100_000,
    /** Head-office complexity cost as a share of revenue. */
    hqRevenueRate: 0.05,
    capacityUpkeep: 15,
    salesCostRate: 0.12,
    countryFixedCost: 25_000,
    countryCostPerUnit: 1.2,
    /** Awareness every market drifts to with no advertising tracks. */
    baseAwareness: 0.35,
    /** Country types the tracks care about. */
    wealthyFrom: 1,
    largeFrom: 60_000,
    /** Local projects and market entry cost more in bigger markets: 1 + size / this. */
    localCostSize: 50_000,
    /** Each extra market adds this share to the price of a track level. */
    trackCostPerMarket: 0.3,
    tracks: {
        adStrong: 0.1,
        adWeak: 0.05,
        /** Monthly upkeep per advertising level, per unit of market size. */
        onlineUpkeep: 0.5,
        massUpkeep: 0.7,
        womSpeed: 0.3,
        womSpillover: 0.15,
        channelStrong: 0.1,
        channelWeak: 0.04,
        directPlateau: 0.03,
        directSpeed: 0.25,
        appealStrong: 5,
        appealWeak: 2,
        loyalty: 0.06,
        premiumTolerance: 0.05,
        costEngineering: 0.06,
        emergingSaving: 0.07,
        hubSaving: 0.1,
        automationUpkeep: 0.2,
        automationExpansion: 0.1,
        leanDiscount: 0.3,
        complianceEntryDiscount: 0.15,
        complianceDealDiscount: 0.15,
        legalPatentDelay: 0.25,
        legalRivalReach: 0.8,
        auditInterestRate: 0.06,
        auditCreditMult: 1.5,
        auditCollection: 0.2
    },
    awarenessGrowth: 0.05,
    awarenessDecay: 0.04,
    pricePositions: { budget: 0.85, standard: 1, premium: 1.15 },
    priceOffsetStep: 0.05,
    maxPriceOffset: 4,
    /** Reach grows on its own after entry: slow start, fast middle, plateau. */
    reachGrowth: 0.11,
    reachPlateau: 0.55,
    maxLocalProjects: 3,
    adBlitzAwareness: 0.25,
    tradePromoReach: 0.15,
    /** Permanent local effects, one per completed local project. */
    local: {
        brandPartnerCeiling: 0.1,
        serviceAppeal: 4,
        localizeAppeal: 7,
        flagshipPlateau: 0.1,
        warehouseSaving: 0.06,
        assemblySaving: 0.12,
        taxDealSaving: 0.3,
        financeTolerance: 0.06
    },
    spilloverAwareness: 0.5,
    spilloverDiscount: 0.25,

    interestRate: 0.09,
    baseCreditLimit: 3_000_000,
    creditRevenueMultiple: 5,
    loanStep: 1_000_000,

    /** Department budgets: each department's default share of gross margin, paid into its fund monthly. */
    defaultBudgetShares: { growth: 0.3, product: 0.1, operations: 0.12, governance: 0.05 },
    /** Day-one funds are this amount times each department's share. */
    budgetSeed: 8_000_000,
    maxBudgetShare: 0.5,

    /** Scrutiny meters (0-100): bands, how fast they move, what drives them and what a fine costs. */
    scrutiny: {
        watch: 30,
        action: 60,
        crisis: 90,
        speed: 0.1,
        /** Each level of the matching Governance track cuts the pressure by this share. */
        cutPerLevel: 0.25,
        /** Global share at which regulator pressure is at its maximum. */
        shareFull: 0.3,
        perMarket: 10,
        perEcosystem: 8,
        perGeneration: 6,
        debtWeight: 50,
        /** Monthly chance of a fine per point of scrutiny above 20. */
        fineChance: 0.004,
        /** Fine as a share of monthly revenue at scrutiny 50. */
        fineRevenue: 0.1,
        reachPenalty: 0.15,
        projectDelay: 0.5,
        appealPenalty: 6,
        interestPenalty: 0.03,
        creditPenalty: 0.5
    },

    maxActivePerDept: 2,
    entryReach: 0.1,
    entryAwareness: 0.05,

    victoryShare: 0.25,
    victoryMarkets: 4,
    victoryStreak: 12,

    eventChance: 0.1
} as const;

export const HOME_OPTIONS: { id: string; label: string }[] = [
    { id: 'na', label: 'North America — wealthy, large market (easier)' },
    { id: 'eu', label: 'Europe — wealthy, large market' }
];

export const RIVALS: {
    id: string;
    name: string;
    color: number;
    homes: string[];
    appeal: number;
}[] = [
    {
        id: 'rival1',
        name: 'Orbix Kinetic',
        color: 0xe76624,
        homes: ['as', 'eu', 'na'],
        appeal: 57
    },
    {
        id: 'rival2',
        name: 'Zentara Labs',
        color: 0x00a888,
        homes: ['eu', 'na', 'as'],
        appeal: 60
    }
];

export const PLAYER_COLOR = 0x338ced;
