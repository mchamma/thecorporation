import type { Dept, InitiativeDef, InitiativeEffect, TrackId } from '../engine/types';

const LEVEL_COST = [1, 1.8, 3];
const LEVEL_MONTHS = [2, 3, 4];

/** A company-wide track: three levels bought in order, each a one-off project paid from the department fund. */
function track(
    id: TrackId,
    dept: Dept,
    group: string,
    name: string,
    desc: string,
    base: number,
    levels: [string, string?][],
    months: number[] = LEVEL_MONTHS
): InitiativeDef {
    return {
        id,
        dept,
        group,
        name,
        desc,
        scope: 'global',
        baseCost: base,
        duration: months[0],
        maxTimes: levels.length,
        levels: levels.map(([levelName, levelDesc], i) => ({
            name: levelName,
            desc: levelDesc ?? '',
            cost: Math.round((base * LEVEL_COST[i]) / 10_000) * 10_000,
            duration: months[i]
        }))
    };
}

/**
 * Two tiers. Company-wide tracks (three levels each) and capacity are bought from the department
 * menus. Local actions (scope 'country') are started from a country: market entry, plus local
 * department actions that share a few project teams.
 */
export const INITIATIVES: InitiativeDef[] = [
    // --- Growth: how fast and how far awareness and reach spread ---
    track(
        'online_ads',
        'growth',
        'Awareness',
        'Online ads',
        'Search and social advertising. Each level lets awareness build 10 points higher in wealthy markets, 5 elsewhere.',
        400_000,
        [['Search ads'], ['Social campaigns'], ['Always-on targeting']]
    ),
    track(
        'mass_media',
        'growth',
        'Awareness',
        'Mass media',
        'TV, outdoor and sponsorship. Each level lets awareness build 10 points higher in large markets, 5 elsewhere.',
        500_000,
        [['Outdoor and print'], ['Television'], ['Global sponsorships']]
    ),
    track(
        'word_of_mouth',
        'growth',
        'Awareness',
        'Word of mouth',
        'Each level makes awareness build 30% faster everywhere, and new markets next to one you already sell in open better known (+15 points of the average next door).',
        350_000,
        [['Referral rewards'], ['Community and reviews'], ['Brand ambassadors']]
    ),
    track(
        'retail',
        'growth',
        'Reach',
        'Retail partners',
        'Store chains stock your product. Each level lets reach grow 10 points higher in wealthy markets, 4 elsewhere.',
        450_000,
        [['Specialist stores'], ['National chains'], ['Premium placement']]
    ),
    track(
        'distributors',
        'growth',
        'Reach',
        'Distributors',
        'Importers and wholesalers carry your product. Each level lets reach grow 10 points higher in emerging markets, 4 elsewhere.',
        450_000,
        [['Importers'], ['Regional distributors'], ['Last-mile network']]
    ),
    track(
        'direct_store',
        'growth',
        'Reach',
        'Direct store',
        'Sell straight to customers. Each level makes reach grow 25% faster and 3 points higher in every market.',
        400_000,
        [['Online store'], ['Marketplaces'], ['Same-day delivery']]
    ),

    // --- Product: how well you convert once a customer has found you ---
    track(
        'design',
        'product',
        'Appeal',
        'Engineering',
        'Chips, cameras and displays. Each level adds 5 appeal in wealthy markets, 2 elsewhere.',
        450_000,
        [['Faster chip'], ['Pro camera system'], ['Flagship hardware']]
    ),
    track(
        'performance',
        'product',
        'Appeal',
        'Performance',
        'Battery, durability and value. Each level adds 5 appeal in emerging markets, 2 elsewhere.',
        450_000,
        [['Longer battery'], ['Rugged build'], ['Best value in class']]
    ),
    track(
        'ecosystem',
        'product',
        'Loyalty',
        'Ecosystem',
        'Apps that only run on your phones keep customers from switching. In markets you have sold in for a year or more, each level makes your offer pull 6% harder.',
        500_000,
        [
            ['Developer SDK', 'Tools that let outside developers build apps for your phones.'],
            ['Developer program', 'Grants, support and events that bring more developers on board.'],
            ['App store', 'One place to find and buy apps, on every phone you sell.']
        ]
    ),
    track(
        'nextgen',
        'product',
        'Generations',
        'Next generation',
        'Replace the ageing phone with a successor: higher appeal and a fresh lifecycle. Half of the old stock is written off at launch.',
        1_200_000,
        [['Generation 2'], ['Generation 3'], ['Generation 4']],
        [6, 6, 6]
    ),

    // --- Operations: what it costs to make and run, and where you can operate cheaply ---
    track(
        'cost_engineering',
        'operations',
        'Cost',
        'Cost engineering',
        'Each level cuts the unit cost of everything you make by 6%.',
        450_000,
        [['Value engineering'], ['Component redesign'], ['Platform architecture']]
    ),
    track(
        'emerging_ops',
        'operations',
        'Cost',
        'Emerging-market operations',
        'Local sourcing and low-cost variants. Each level cuts the unit cost of units sold in emerging markets by 7%.',
        400_000,
        [['Local sourcing'], ['Low-cost variants'], ['Frugal supply chain']]
    ),
    track(
        'hubs',
        'operations',
        'Cost',
        'Regional hubs',
        'Shared back offices and logistics. Each level cuts the monthly running cost of every market by 10%.',
        450_000,
        [['Shared service centre'], ['Regional hubs'], ['Global back office']]
    ),
    track(
        'automation',
        'operations',
        'Factory',
        'Automation',
        'Each level cuts factory upkeep by 20% and makes capacity expansions 10% cheaper.',
        450_000,
        [['Line automation'], ['Robotics'], ['Lights-out factory']]
    ),
    track(
        'supply',
        'operations',
        'Factory',
        'Supply resilience',
        'Each level halves the impact of supply shocks.',
        400_000,
        [['Second source'], ['Safety-stock contracts'], ['Multi-region supply']]
    ),
    {
        id: 'capacity',
        dept: 'operations',
        name: 'Capacity expansion',
        desc: 'Add production lines: +50% capacity (at least 4,000 units a month). Raises monthly upkeep. Repeatable.',
        scope: 'global',
        baseCost: 0,
        duration: 5
    },

    // --- Governance: compliance, legal and audit ---
    track(
        'compliance',
        'governance',
        'Compliance',
        'Compliance',
        'Each level cuts regulator scrutiny by 25% and makes local incentive deals 15% cheaper.',
        300_000,
        [
            ['Compliance office', 'Market entry costs 15% less.'],
            ['Regulatory licences', 'Unlocks the regulated markets: Asia and Africa.'],
            ['Global certification', 'Market entry takes one month less.']
        ]
    ),
    track('legal', 'governance', 'Legal', 'Legal', 'Each level cuts law-firm scrutiny by 25%.', 350_000, [
        ['Patent portfolio', "Rivals' product projects take 25% longer."],
        ['Litigation team', 'Product recalls cost half as much, and rival price wars last half as long.'],
        ['Exclusive deals', "Rivals' reach grows 20% slower in markets you sell in."]
    ]),
    track('audit', 'governance', 'Audit', 'Audit', 'Each level cuts auditor scrutiny by 25%.', 300_000, [
        ['Clean audit', 'Interest on debt falls from 9% to 6% a year.'],
        ['Investor-grade reporting', 'Credit limit +50%.'],
        ['Credit control', 'Customers pay faster: 20 points more of what they owe is collected each month.']
    ]),

    // --- Local tier ---
    {
        id: 'entry',
        dept: 'growth',
        name: 'Enter market',
        desc: 'Set up sales offices across the region. Reach and awareness then grow on their own over time.',
        scope: 'country',
        baseCost: 700_000,
        duration: 5,
        maxTimes: 1
    },
    {
        id: 'advertising',
        dept: 'growth',
        name: 'Ad blitz',
        desc: 'Six months of heavy local advertising. Awareness +25 points here while it runs.',
        temporary: true,
        scope: 'country',
        baseCost: 220_000,
        duration: 6
    },
    {
        id: 'brand_partner',
        dept: 'growth',
        name: 'Local brand partnership',
        desc: 'Sponsor a local team or celebrity. Awareness here can permanently build 10 points higher.',
        scope: 'country',
        baseCost: 300_000,
        duration: 5,
        maxTimes: 1
    },
    {
        id: 'trade_promo',
        dept: 'growth',
        name: 'Trade promotion',
        desc: 'Six months of retailer incentives and in-store displays. Reach +15 points here while it runs.',
        temporary: true,
        scope: 'country',
        baseCost: 180_000,
        duration: 6
    },
    {
        id: 'flagship',
        dept: 'growth',
        name: 'Flagship stores',
        desc: 'Your own stores in the biggest cities. Reach here can permanently grow 10 points higher.',
        scope: 'country',
        baseCost: 350_000,
        duration: 5,
        maxTimes: 1
    },
    {
        id: 'localization',
        dept: 'product',
        name: 'Localize product',
        desc: 'Adapt the product to local tastes and standards. Permanent appeal bonus here (+7).',
        scope: 'country',
        baseCost: 250_000,
        duration: 4,
        maxTimes: 1
    },
    {
        id: 'service_centre',
        dept: 'product',
        name: 'Service centre',
        desc: 'Local repairs and support. Permanent appeal bonus here (+4).',
        scope: 'country',
        baseCost: 200_000,
        duration: 4,
        maxTimes: 1
    },
    {
        id: 'warehouse',
        dept: 'operations',
        name: 'Local distribution centre',
        desc: 'Ship in bulk and distribute locally. Cuts the unit cost of everything sold here by 6%.',
        scope: 'country',
        baseCost: 300_000,
        duration: 5,
        maxTimes: 1
    },
    {
        id: 'assembly',
        dept: 'operations',
        name: 'Local assembly plant',
        desc: 'Final assembly in the country avoids duties and freight. Cuts unit cost here by a further 12%.',
        scope: 'country',
        baseCost: 900_000,
        duration: 8,
        maxTimes: 1,
        requires: ['warehouse']
    },
    {
        id: 'tax_deal',
        dept: 'governance',
        name: 'Investment incentives deal',
        desc: 'Negotiate tax breaks with the local government. Cuts your running costs here by 30%.',
        scope: 'country',
        baseCost: 150_000,
        duration: 3,
        maxTimes: 1
    },
    {
        id: 'customer_finance',
        dept: 'governance',
        name: 'Customer financing',
        desc: 'Offer instalment plans with a local bank. Buyers here accept prices about 6% higher.',
        scope: 'country',
        baseCost: 200_000,
        duration: 3,
        maxTimes: 1
    }
];

export const INITIATIVE_BY_ID = Object.fromEntries(INITIATIVES.map((i) => [i.id, i])) as Record<
    InitiativeEffect,
    InitiativeDef
>;

/** Company-wide tracks, in menu order. */
export const TRACKS = INITIATIVES.filter((i) => i.levels);

/** Local department actions, started per country. They share the limited local project teams. */
export const LOCAL_ACTION_IDS: InitiativeEffect[] = INITIATIVES.filter(
    (i) => i.scope === 'country' && i.id !== 'entry'
).map((i) => i.id);

export interface ComboDef {
    id: 'viral' | 'premium' | 'lean';
    dept: Dept;
    name: string;
    desc: string;
    needs: [TrackId, number][];
}

/** Bonuses unlocked by holding two tracks at level 2 or higher. */
export const COMBOS: ComboDef[] = [
    {
        id: 'viral',
        dept: 'growth',
        name: 'Viral launch',
        desc: 'New markets open with double the starting reach.',
        needs: [
            ['online_ads', 2],
            ['direct_store', 2]
        ]
    },
    {
        id: 'premium',
        dept: 'product',
        name: 'Premium brand',
        desc: 'Buyers in wealthy markets accept prices 5% higher.',
        needs: [
            ['design', 2],
            ['retail', 2]
        ]
    },
    {
        id: 'lean',
        dept: 'operations',
        name: 'Lean supply chain',
        desc: 'Local distribution centres and assembly plants cost 30% less.',
        needs: [
            ['cost_engineering', 2],
            ['hubs', 2]
        ]
    }
];

export const DEPTS: { id: Dept; name: string; icon: string; blurb: string }[] = [
    { id: 'growth', name: 'Growth', icon: '📣', blurb: 'Marketing and sales: how fast you spread, and where.' },
    { id: 'product', name: 'Product', icon: '🔬', blurb: 'How well you convert and what price you can hold.' },
    { id: 'operations', name: 'Operations', icon: '🏭', blurb: 'What it costs to make, ship and run.' },
    { id: 'governance', name: 'Governance', icon: '⚖️', blurb: 'Compliance, legal and audit.' }
];

/** Icon shown on the department boards for each track (and capacity). */
export const TRACK_ICONS: Partial<Record<InitiativeEffect, string>> = {
    online_ads: '🔍',
    mass_media: '📺',
    word_of_mouth: '💬',
    retail: '🏬',
    distributors: '🚚',
    direct_store: '🛒',
    design: '⚙️',
    performance: '🔋',
    ecosystem: '🔗',
    nextgen: '🚀',
    cost_engineering: '✂️',
    emerging_ops: '🌍',
    hubs: '🏢',
    automation: '🤖',
    supply: '⛓️',
    capacity: '🏗️',
    compliance: '📜',
    legal: '🛡️',
    audit: '🧾'
};
