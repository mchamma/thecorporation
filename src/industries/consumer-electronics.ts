import CEO from '../rules/ceo.json';
import GAME from '../rules/game.json';
import OFFICERS from '../rules/officers.json';
import STAFF from '../rules/staff.json';
import SUPPLY from '../rules/supply.json';
/** Tunable rules for the smartphone industry. All money is fictional USD in whole dollars. */
export const RULES = {
    /** Not a deadline: the month by which the board expects the share price to have reached the target. */
    totalMonths: 120,
    refPrice: 400,
    /** Weight of local brands and non-consumption in every market. */
    outsideOption: 0.9,
    priceElasticity: 2.5,
    maxPriceFactor: 2.5,
    appealRef: 60,

    /** How a game starts and how it ends: tweak in src/rules/game.json. */
    /** What a rival starts with, and what the player starts with at each difficulty. */
    startCash: GAME.start.cash,
    playerCash: GAME.start.playerCash as Record<string, number>,
    /** Day one: how the starting cash is split between the departments by default, and the step for moving money. */
    startFunds: GAME.start.departmentFunds,
    /** Months old the player's first phone is on day one. Rivals' phones start six months old. */
    playerPhoneAge: GAME.start.playerPhoneAge,
    fundStep: GAME.start.fundStep,
    end: GAME.end,
    /** Demand nobody paid for: your own web store, and owners telling other people. See src/rules/game.json. */
    organic: GAME.organic,
    startCapacity: SUPPLY.startCapacity,
    startUnitCost: 240,
    /**
     * The player's edge on manufacturing cost: every phone the player makes costs this share of what the
     * formula gives. 1 is none; 0.9 is 10% cheaper, which lifts gross margin from about 47% to about 52%.
     * It is read each month, so a change applies to a game already under way.
     */
    playerUnitCost: 0.9,
    startCollectionRate: 0.6,
    startAppeal: 58,
    homeAwareness: GAME.start.homeAwareness,
    homeReach: GAME.start.homeReach,
    /** Rivals are small local incumbents: they start a little known and a little stocked at home. */
    rivalHomeAwareness: GAME.start.rivalHomeAwareness,
    rivalHomeReach: GAME.start.rivalHomeReach,

    /** Fixed head-office cost. Payroll (see staff) now carries most of it. */
    hqOverhead: 75_000,
    /** Head-office complexity cost as a share of revenue. */
    hqRevenueRate: 0.05,
    capacityUpkeep: SUPPLY.upkeepPerUnitOfCapacity,
    /** Regional factories and shipping: tweak in src/rules/supply.json (explained in src/rules/README.md). */
    supply: SUPPLY,
    salesCostRate: 0.12,
    countryFixedCost: 25_000,
    /** Sales network cost per phone sold in a region, on top of the fixed office. */
    countryCostPerUnit: 4,
    /** Awareness every market drifts to with no advertising tracks. */
    baseAwareness: 0.35,
    /** Country types the tracks care about. */
    wealthyFrom: 1,
    largeFrom: 60_000,
    /** Market entry costs more in bigger markets: 1 + size / this. */
    localCostSize: 50_000,
    /** Each extra market adds this share to the price of a track level. */
    /** A regional level costs its list price x (base + perSize x region size / a large market). */
    regionCost: { base: 0.3, perSize: 0.5 },
    trackCostPerMarket: 0.3,
    /**
     * A new phone generation: work done on the old model's hardware has to be done again for the new one.
     * Each listed track drops by `levelsLost` at launch (set past the top level, so it starts again from
     * zero, for the player and rivals alike); re-fitting a dropped level costs and takes this
     * share of the normal price and time. Tracks not listed belong to the company and carry over.
     */
    newModel: {
        tracks: ['design', 'performance'] as const,
        levelsLost: 99,
        /**
         * A new phone grows out of design work on the current one: the player needs this Product design
         * level before starting a generation, and each level held then makes it this much quicker to build.
         */
        needsDesign: 1,
        designSpeed: 0.1,
        /** Appeal lost for each generation a phone is behind the newest one on sale, and the most that can cost. */
        behindAppeal: 4,
        behindMax: 12,
        refitCost: 0.5,
        refitTime: 0.5
    },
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
        /**
         * Each Operating system level makes the phone age this much more slowly once it is past its peak
         * (osAgingFrom months): software updates keep an older phone fresh.
         */
        osAging: 0.1,
        osAgingFrom: 24,
        /** Each Product design level makes the phone age this much more slowly, from launch: better hardware dates less quickly. */
        designAging: 0.05,
        /**
         * Finishing a Product design level is a hardware refresh: it takes this many months off the
         * phone's age, but never below the age at which a phone reaches its peak.
         */
        designRefresh: 4,
        designRefreshFloor: 6,
        loyalty: 0.06,
        /**
         * The phone's class, from its Product design and Performance levels added together: the name of
         * each class, the levels it needs, and how far above the reference price its buyers will go.
         */
        phoneClass: {
            names: ['Essential', 'Signature', 'Flagship'],
            needs: [0, 2, 4],
            tolerance: [0, 0.03, 0.06]
        },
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
    spilloverAwareness: 0.5,
    spilloverDiscount: 0.25,

    /** Borrowing: the rate a new company pays and what brings it down. See src/rules/game.json. */
    lending: GAME.finance,
    baseCreditLimit: 3_000_000,
    creditRevenueMultiple: 5,
    loanStep: 1_000_000,
    /**
     * Long-term debt and equity. A term loan is cheaper than the credit line but is repaid on a fixed
     * schedule and cannot be paid off early. New shares are sold below the current price, and not often.
     */
    financing: {
        term: { years: 5, rateDiscount: 0.03, minRate: 0.04, limitMultiple: 1, auditLevel: 1 },
        equity: { sizes: [0.05, 0.1, 0.2], discount: 0.1, gapMonths: 12, boardPerTenth: 3 }
    },

    /** Department budgets: each department's default share of gross margin, paid into its fund monthly. */
    defaultBudgetShares: { growth: 0.3, product: 0.1, operations: 0.12, legal: 0.04, governance: 0.02 },
    /** Loading an older save: the part of the shared Governance fund that becomes the Legal fund. */
    legacyLegalSplit: 0.7,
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
        generationsCounted: 3,
        debtWeight: 50,
        /** Monthly chance of a fine per point of scrutiny above 20. */
        /** Contesting a case: chance of winning, the bill if you lose (times the settlement) and the swing in the meter. */
        fightWin: 0.4,
        fightWinPerLevel: 0.15,
        fightLossMult: 2.2,
        fightSwing: 10,
        /** Months a contested case takes to reach a ruling. */
        caseMonths: 6,
        /** An ordinary case waits on the Legal docket this many months for an answer, then is settled. */
        answerMonths: 3,
        /** A case stops the game only when settling it would take at least this share of cash on hand. */
        majorCaseCash: 0.33,
        /** Regulators act region by region: months before the same region can bring another case. */
        regionCaseGap: 12,
        fineChance: 0.004,
        /** Fine as a share of monthly revenue at scrutiny 50. */
        fineRevenue: 0.1,
        reachPenalty: 0.15,
        projectDelay: 0.5,
        appealPenalty: 6,
        interestPenalty: 0.03,
        creditPenalty: 0.5
    },

    /** Chief officers: pay, loyalty and the events around them. See src/rules/officers.json. */
    officers: OFFICERS,

    /** Headcount: tweak the numbers in src/rules/staff.json (explained in src/rules/README.md). */
    staff: {
        start: STAFF.startingTeam,
        step: STAFF.hireStep,
        maxTeam: STAFF.maxTeam,
        /** How project size and the people needed to keep levels running grow with sales. */
        projects: STAFF.projects,
        skills: STAFF.skills,
        /** People each home team lends to a market entry while it runs, by department. */
        entryDraw: STAFF.entryDraw as Partial<Record<string, number>>,
        hireCost: STAFF.hireCostPerPerson,
        severanceMonths: STAFF.severanceMonths,
        layoffBoard: STAFF.layoffBoardPenalty,
        maxParallel: STAFF.maxParallelProjects,
        /** People's worth of work a chief does alone on a team with nobody free, and how many projects they run that way. */
        officerCrew: 1,
        officerProjects: 1,
        skillSpeed: STAFF.skillSpeed
    },

    /**
     * Board sentiment (0-100). It drifts each month toward base plus the factors below, and a board
     * left furious for fireMonths replaces the CEO.
     */
    board: {
        start: 65,
        base: 60,
        speed: 0.1,
        /** Sentiment at which each mood begins: angry, annoyed, neutral, happy, delighted. Below the first is furious. */
        bands: [15, 30, 45, 65, 85],
        profit: 15,
        loss: -20,
        longLoss: -10,
        longLossMonths: 6,
        /** Share against the pace needed to hit the target by the end: points per 100% ahead or behind, and the caps. */
        /** Share price against steady compound growth to the target: points per 100% ahead or behind, and the caps. */
        priceWeight: 35,
        ahead: 20,
        /**
         * Behind the expected price: points lost each time the price halves against it, and the most that
         * can cost. Half of what was expected is one halving; a twentieth is more than four.
         */
        perHalving: 12,
        behind: 70,
        /** A falling share price: full penalty once it has lost fallFull over six months. */
        fall: 15,
        fallFull: 0.3,
        /** Idle cash: full penalty once cash is twice the level the board accepts. */
        hoard: 20,
        scrutinyPerBand: 10,
        debt: 15,
        fireMonths: 6,
        /** Months off the firing clock for each month the board is not furious: a brief recovery buys little. */
        forgiveness: 1,
        /** A young company: the board's displeasure over losses and the share price builds up over these months. */
        graceMonths: GAME.start.boardGraceMonths
    },

    /**
     * Discretionary spending: money left idle in a department's fund gets spent. Each month a fund
     * spends `rate` of what it holds beyond `bufferMonths` of the department's running costs (never
     * less than `floor`), as real cash with nothing to show for it, and never more than `cap` of what
     * the fund was paid that month: a careless budget wastes part of the allowance, not all of it. Every Audit level takes `perAudit`
     * off the rate and a settled CFO takes `cfo` off, down to `minFactor` of it. Nothing is spent this
     * way in the first `graceMonths`. The CFO writes about it once it passes `memoFloor` a month.
     */
    discretionary: {
        rate: 0.1,
        cap: 0.1,
        bufferMonths: 3,
        floor: 500_000,
        graceMonths: 12,
        perAudit: 0.2,
        cfo: 0.2,
        minFactor: 0.2,
        memoFloor: 20_000
    },
    /**
     * The year-end close. The books close `baseMonths` after the year ends, less the months each
     * of these saves, and never sooner than `minMonths`. At `stopSpeed` or slower the clock stops
     * and the dashboard opens; faster than that it is only posted. A decision left unanswered for
     * `decisionMonths` is settled with its cautious option.
     */
    close: {
        baseMonths: 6,
        cfo: 1,
        experienced: 1,
        erp: 1,
        team: 1,
        skilled: 1,
        minMonths: 1,
        stopSpeed: 8,
        decisionMonths: 3
    },

    /** Memos from the chief officers: how often they write, and what makes each subject worth raising. */
    memo: {
        /** A memo of any kind (board, internal, legal) is cleared away once it is older than this many months. */
        expireMonths: 12,
        /** No memos in the first months, and at least this many months between any two. */
        quietMonths: 3,
        between: 2,
        /** Months before the same officer writes again, and before a subject comes up again. */
        gap: 4,
        repeat: 12,
        /** Phone age (months) at which the CTO asks for a successor, and for operating system work. */
        phoneAge: 18,
        osAge: 12,
        /** A rival's phone this many appeal points ahead of ours is worth a memo from the CTO. */
        appealGap: 2,
        /** Demand over sales by this factor: the COO asks for capacity. */
        shortfall: 1.1,
        /** Monthly freight into one region that makes a local factory worth raising. */
        freight: 50000,
        /** A case with this many months left to answer is urgent. */
        claimMonths: 2,
        /** The CFO asks for an ERP system from this month on. */
        erpMonth: 6,
        /** Credit-line debt over this many months of sales (and over the floor) is too much. */
        creditMonths: 3,
        creditFloor: 500000,
        /** A fund holding this many months of its income (and over the floor) is not being spent. */
        fundMonths: 8,
        fundFloor: 1000000,
        /** Share price behind the board's expectation and operating profit under this share of sales: the CFO asks for cost cuts. */
        marginFloor: 0.15
    },

    /** Board warnings: how long each problem must be ignored first. Each kind is given once. */
    advisor: {
        quietMonths: 6,
        /** Losses in the first months are expected and do not count toward the losing-money warning. */
        startupMonths: 12,
        financeMonths: 6,
        scrutinyMonths: 4,
        capacityMonths: 6,
        /** Demand must exceed sales by this factor to count as turning customers away. */
        shortfall: 1.25,
        productAge: 30,
        advertisingMonths: 4
    },

    entryReach: 0.1,
    entryAwareness: 0.05,

    /**
     * The share price: the goal of the game. Value = annual profit x a multiple + part of annual
     * revenue + net cash. The company starts private and can list (IPO) once it qualifies.
     */
    stock: {
        shares: GAME.start.shares,
        startPrice: GAME.start.sharePrice,
        minPrice: GAME.end.sharePriceFloor,
        /**
         * Milestones: listed, and the price at or above the next one for holdMonths in a row. The game goes
         * on after each; `target` is the first, and past the last listed one they keep doubling.
         */
        milestones: [100, 250, 500, 1000, 2500, 5000, 10000],
        target: 100,
        holdMonths: 3,
        /** Share of the gap to fair value closed each month, and the monthly wobble of a listed stock. */
        speed: 0.25,
        noise: 0.03,
        baseMultiple: 10,
        growthWeight: 40,
        growthMin: -0.2,
        growthMax: 0.5,
        scrutinyPerBand: 2,
        publicPremium: 3,
        minMultiple: 5,
        maxMultiple: 30,
        revenueWeight: 0.5,
        /**
         * Phones are a growth industry: the board expects the shares to trade at no less than this many
         * times the last year's earnings per share, whatever the date. A profitable company on a low
         * P/E is behind, however far ahead of the calendar it is.
         */
        expectedPE: { easy: 14, normal: 18, hard: 22 },
        /** Falling short of that multiple weighs this many times what falling short of the date does. */
        peWeight: 2,
        ipo: { price: 20, streak: 6, markets: 2, auditLevel: 3, float: 0.2, fees: 0.05, boardBonus: 10 },
        dividend: { idleMonths: 3, minIdle: 5_000_000, boardBonus: 10 }
    },

    eventChance: 0.1,
    /**
     * Product recalls: how much likelier a defect is in the months after a new generation launches and
     * while Engineering is too small for what it has built, and how much each Product design level cuts it.
     */
    recall: {
        launchMonths: 6,
        launchMult: 3,
        shortStaffedMult: 2,
        cutPerDesignLevel: 0.25,
        /** A generation finished by a consulting firm: recalls are this much likelier for the launch months. */
        rushedMult: 2
    },
    /**
     * A consulting firm, hired once for one running action: the time left is multiplied by `speed`. The
     * fee is `costShare` of the action's price for the part of the whole job the firm takes over, so
     * halving a job that has just started costs 40% of its price and one that is nearly done far less.
     */
    firm: {
        speed: 0.5,
        costShare: 0.8,
        /** A firm only takes on a project with more than this many months left. */
        minMonths: 5,
        /** Months a firm is unavailable after a job it worked on finishes. */
        restMonths: 6,
        /** Chance each month that a free firm pitches a discount on one running action, and what it offers. */
        pitchChance: 0.1,
        pitchDiscount: 0.3,
        pitchMonths: 3
    },

    /** What the CEO can learn and then do in person. See src/rules/ceo.json. */
    ceo: CEO
} as const;

/**
 * Regions the player can start in. The headquarters is picked within one of them: each option is the
 * city in that country best known for phones and consumer electronics.
 */
export const HOME_OPTIONS: { id: string; label: string; countries: string[] }[] = [
    {
        id: 'na',
        label: 'North America — wealthy, large market (easier)',
        countries: ['Cupertino, United States', 'Waterloo, Canada', 'Guadalajara, Mexico']
    },
    {
        id: 'eu',
        label: 'Europe — wealthy, large market',
        countries: [
            'Cambridge, United Kingdom',
            'Munich, Germany',
            'Paris, France',
            'Eindhoven, Netherlands',
            'Stockholm, Sweden',
            'Espoo, Finland'
        ]
    }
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
