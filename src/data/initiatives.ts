import ACTIONS from '../rules/actions.json';
import STAFF from '../rules/staff.json';
import type { Dept, InitiativeDef, InitiativeEffect, Seat, TrackId } from '../engine/types';

const LEVEL_COST = [1, 1.8, 3];

/** Skill, crew and months of each action, from src/rules/actions.json. */
function plan(id: InitiativeEffect, index = 0): { skill: number; people: number; months: number } {
    const rows = (ACTIONS as Record<string, { skill?: string; people: number; months: number }[]>)[id];
    if (!rows?.length) throw new Error(`actions.json has no entry for ${id}`);
    const row = rows[Math.min(index, rows.length - 1)];
    const skill = row.skill ? STAFF.skills.findIndex((k) => k.name === row.skill) : 0;
    if (skill < 0) throw new Error(`actions.json: ${id} asks for an unknown skill "${row.skill}"`);
    return { skill, people: row.people, months: row.months };
}

/** A company-wide track: three levels bought in order, each a one-off project paid from the department fund. */
function track(
    id: TrackId,
    dept: Dept,
    group: string,
    name: string,
    desc: string,
    base: number,
    levels: [string, string?][],
    /** Can be bought again without limit: each time past the listed levels is priced and planned like the last. */
    endless = false
): InitiativeDef {
    return {
        id,
        dept,
        group,
        name,
        desc,
        scope: 'global',
        baseCost: base,
        duration: plan(id).months,
        people: plan(id).people,
        skill: plan(id).skill,
        maxTimes: endless ? undefined : levels.length,
        levels: levels.map(([levelName, levelDesc], i) => ({
            name: levelName,
            desc: levelDesc ?? '',
            cost: Math.round((base * LEVEL_COST[i]) / 10_000) * 10_000,
            duration: plan(id, i).months,
            people: plan(id, i).people,
            skill: plan(id, i).skill
        }))
    };
}

/**
 * Company-wide tracks (three levels each) and capacity are bought from the department menus.
 * Market entry is the one action started from a region on the map.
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
        'Product design',
        'Chips, cameras and displays. Each level adds 5 appeal in wealthy markets, 2 elsewhere, and makes the phone age 5% more slowly. Finishing a level also takes 4 months off its age.',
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
        'os',
        'product',
        'Platform',
        'Operating system',
        'The software every one of your phones runs. Updates keep an older phone fresh: each level makes the phone age 10% more slowly once it is two years old. It carries over to each new generation.',
        500_000,
        [
            ['Custom interface', 'Your own look and features on top of a licensed system.'],
            ['Own services', 'Your own cloud, payments and assistant, built into every phone.'],
            ['Own operating system', 'A system you control from top to bottom, tuned to your hardware.']
        ]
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
        true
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
        'Each level makes every line in this region produce 15% more and cuts the workers a shift needs by 15%.',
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
        duration: plan('capacity').months,
        people: plan('capacity').people,
        skill: plan('capacity').skill
    },
    {
        id: 'factory',
        dept: 'operations',
        name: 'Build a factory',
        desc: 'A new plant in this region, with its first production lines.',
        scope: 'global',
        baseCost: 0,
        duration: plan('factory').months,
        people: plan('factory').people,
        skill: plan('factory').skill
    },
    {
        id: 'line',
        dept: 'operations',
        name: 'Add a production line',
        desc: 'One more line in a factory that has room for it.',
        scope: 'global',
        baseCost: 0,
        duration: plan('line').months,
        people: plan('line').people,
        skill: plan('line').skill
    },

    // --- Governance: compliance, legal and audit ---
    track(
        'compliance',
        'governance',
        'Compliance',
        'Compliance',
        'Each level cuts regulator scrutiny by 25%.',
        300_000,
        [
            [
                'Compliance office',
                'Unlocks expansion into new regions that are not regulated, and market entry costs 15% less.'
            ],
            ['Regulatory licences', 'Unlocks the regulated regions: Asia and Africa.'],
            ['Global certification', 'Market entry takes one month less.']
        ]
    ),
    track('legal', 'governance', 'Legal', 'Legal', 'Each level cuts law-firm scrutiny by 25%.', 350_000, [
        ['Patent portfolio', "Rivals' product projects take 25% longer."],
        ['Litigation team', 'Product recalls cost half as much, and rival price wars last half as long.'],
        ['Exclusive deals', "Rivals' reach grows 20% slower in markets you sell in."]
    ]),
    track('audit', 'governance', 'Audit', 'Audit', 'Each level cuts auditor scrutiny by 25%.', 300_000, [
        [
            'ERP system',
            'One set of books lenders can trust. Every Audit level takes 1.5 points off the interest on your debt.'
        ],
        [
            'Internal controls',
            'Approvals and credit checks on every sale: 20 points more of what customers owe is collected each month.'
        ],
        ['Big-firm external audit', 'A clean opinion from a top audit firm: credit limit +50%.']
    ]),

    // --- Local tier ---
    {
        id: 'entry',
        dept: 'growth',
        name: 'Enter market',
        desc: 'Set up sales offices across the region. Reach and awareness then grow on their own over time.',
        scope: 'country',
        baseCost: 700_000,
        duration: plan('entry').months,
        people: plan('entry').people,
        skill: plan('entry').skill,
        maxTimes: 1
    }
];

export const INITIATIVE_BY_ID = Object.fromEntries(INITIATIVES.map((i) => [i.id, i])) as Record<
    InitiativeEffect,
    InitiativeDef
>;

/** Company-wide tracks, in menu order. */
export const TRACKS = INITIATIVES.filter((i) => i.levels);

export interface ComboDef {
    id: 'viral' | 'lean';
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
        id: 'lean',
        dept: 'operations',
        name: 'Lean supply chain',
        desc: 'Factories and production lines cost 30% less.',
        needs: [
            ['cost_engineering', 2],
            ['hubs', 2]
        ]
    }
];

export const DEPTS: { id: Dept; name: string; icon: string; blurb: string }[] = [
    { id: 'growth', name: 'Marketing', icon: '📣', blurb: 'Advertising and sales: how fast you spread, and where.' },
    { id: 'product', name: 'Engineering', icon: '🔬', blurb: 'How well you convert and what price you can hold.' },
    { id: 'operations', name: 'Operations', icon: '🏭', blurb: 'What it costs to make, ship and run.' },
    { id: 'governance', name: 'Governance', icon: '⚖️', blurb: 'Compliance, legal and audit.' }
];

/** The funds the budget is split across: one per chief officer, so Legal and Finance are apart. */
export const FUNDS: { id: Seat; name: string; icon: string; blurb: string }[] = [
    {
        id: 'growth',
        name: 'Marketing',
        icon: '📣',
        blurb: 'Advertising, word of mouth and sales channels, and market entries. Also pays advertising upkeep every month.'
    },
    {
        id: 'product',
        name: 'Engineering',
        icon: '🔬',
        blurb: 'Product design, performance, the operating system, ecosystem and new phone generations.'
    },
    {
        id: 'operations',
        name: 'Operations',
        icon: '🏭',
        blurb: 'Cost engineering, hubs, automation, supply resilience and capacity.'
    },
    {
        id: 'legal',
        name: 'Legal',
        icon: '⚖️',
        blurb: 'Compliance and legal work, the legal teams in every region, and the CLO.'
    },
    { id: 'governance', name: 'Finance', icon: '🏦', blurb: 'Audit and the CFO.' }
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
    os: '💿',
    ecosystem: '🔗',
    nextgen: '🚀',
    cost_engineering: '✂️',
    emerging_ops: '🌍',
    hubs: '🏢',
    automation: '🤖',
    supply: '⛓️',
    capacity: '🏗️',
    factory: '🏭',
    line: '⚙️',
    compliance: '📜',
    legal: '🛡️',
    audit: '🧾'
};

/** One icon per level of each track, in level order. Falls back to the track icon. */
export const LEVEL_ICONS: Partial<Record<InitiativeEffect, string[]>> = {
    online_ads: ['🔍', '📱', '🎯'],
    mass_media: ['📰', '📺', '🏟️'],
    word_of_mouth: ['🎁', '⭐', '🎤'],
    retail: ['🏪', '🏬', '💎'],
    distributors: ['📦', '🚚', '🛵'],
    direct_store: ['🛒', '🛍️', '⚡'],
    design: ['⚙️', '📷', '🏆'],
    performance: ['🔋', '💪', '💰'],
    os: ['🪟', '☁️', '💿'],
    ecosystem: ['🧩', '👥', '📲'],
    nextgen: ['🚀', '✨', '🌟'],
    cost_engineering: ['✂️', '🔩', '📐'],
    emerging_ops: ['🌱', '🏷️', '🌍'],
    hubs: ['🗂️', '🏢', '🌐'],
    automation: ['🔧', '🤖', '🌙'],
    supply: ['⛓️', '📦', '🗺️'],
    compliance: ['📋', '📜', '🏅'],
    legal: ['💡', '🔨', '✍️'],
    audit: ['🖥️', '🔐', '🧾']
};
