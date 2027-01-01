import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { boost } from './officers';
import { COMBOS, INITIATIVE_BY_ID, type ComboDef } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import type { Company, CountryDef, InitiativeDef, InitiativeEffect, ScrutinyKind, TrackId } from './types';

const T = RULES.tracks;

const TOP_POWER = Math.max(...COUNTRIES.map((c) => c.purchasingPower));

/**
 * How dear it is to make things and pay people in a region, against the wealthiest one (1.0).
 * Poorer regions sell at lower prices, but wages and production cost less there too.
 */
export function costIndex(regionId: string): number {
    const c = COUNTRY_BY_ID[regionId];
    if (!c) return 1;
    const floor = RULES.supply.localCostFloor;
    return floor + ((1 - floor) * c.purchasingPower) / TOP_POWER;
}

/** Governance tracks bought once for the whole company and run from the home region. */
const HEAD_OFFICE = new Set<string>(['legal', 'audit']);

/**
 * Growth and Operations tracks and Compliance are bought region by region. Product tracks belong to
 * the whole company, and so do Legal and Audit. Capacity is regional too: each region has its own factory.
 */
export function isRegionalTrack(def: InitiativeDef): boolean {
    if (HEAD_OFFICE.has(def.id)) return false;
    return (
        (!!def.levels || def.id === 'capacity' || def.id === 'factory' || def.id === 'line') && def.dept !== 'product'
    );
}
export function isRegional(id: InitiativeEffect): boolean {
    return isRegionalTrack(INITIATIVE_BY_ID[id]);
}

function presentIds(company: Company): string[] {
    return COUNTRIES.filter((c) => company.markets[c.id].present).map((c) => c.id);
}

/**
 * Level (0-3) of a track in one region. The player holds regional tracks per region; rivals buy
 * every track once for the whole company, so their level is the same everywhere.
 */
export function lvlIn(company: Company, id: TrackId, regionId: string): number {
    if (company.isPlayer && isRegional(id)) return company.completed[`${id}@${regionId}`] ?? 0;
    return company.completed[id] ?? 0;
}

/**
 * The Compliance level that decides where a company may expand: the player's is the one held at home,
 * so a newly entered region never closes the door on the next one.
 */
export function entryCompliance(company: Company): number {
    return company.isPlayer ? lvlIn(company, 'compliance', company.homeId) : lvl(company, 'compliance');
}

/** Average level of a track across the regions the company sells in (not rounded). */
export function lvlAvg(company: Company, id: TrackId): number {
    if (!company.isPlayer || !isRegional(id)) return company.completed[id] ?? 0;
    const regions = presentIds(company);
    if (!regions.length) return 0;
    return regions.reduce((sum, r) => sum + lvlIn(company, id, r), 0) / regions.length;
}

/**
 * Company-wide level of a track. For a regional track this is the average across your regions,
 * rounded down: a new region with nothing in place pulls it down.
 */
export function lvl(company: Company, id: TrackId): number {
    return Math.floor(lvlAvg(company, id) + 1e-9);
}

export function isWealthy(country: CountryDef): boolean {
    return country.purchasingPower >= RULES.wealthyFrom;
}

export function isLarge(country: CountryDef): boolean {
    return country.marketSize >= RULES.largeFrom;
}

/** Compliance a company needs at home to enter a region: level 1 for one next door to home, level 2 for one further away. */
export function entryComplianceNeed(company: Company, countryId: string): number {
    return COUNTRY_BY_ID[company.homeId].neighbours.includes(countryId) ? 1 : 2;
}

/** A combo holds in one region when every track it needs is at the level there; without a region, when it holds anywhere. */
export function hasCombo(company: Company, id: ComboDef['id'], regionId?: string): boolean {
    const combo = COMBOS.find((c) => c.id === id)!;
    const holds = (r: string) => combo.needs.every(([track, level]) => lvlIn(company, track, r) >= level);
    return regionId ? holds(regionId) : presentIds(company).some(holds);
}

// --- Scrutiny ---

/** 0 calm, 1 watch (fines possible), 2 action (standing penalty), 3 crisis (harsher penalty). */
export function scrutinyBand(company: Company, kind: ScrutinyKind): number {
    const value = company.scrutiny[kind];
    const s = RULES.scrutiny;
    return value >= s.crisis ? 3 : value >= s.action ? 2 : value >= s.watch ? 1 : 0;
}

// --- Growth ---

/** Awareness ceiling added by advertising tracks in one market. Nothing while advertising is on hold. */
export function adCeilingBonus(company: Company, countryId: string): number {
    if (company.marketingPaused) return 0;
    const c = COUNTRY_BY_ID[countryId];
    const online = isWealthy(c) ? T.adStrong : T.adWeak;
    const mass = isLarge(c) ? T.adStrong : T.adWeak;
    return lvlIn(company, 'online_ads', countryId) * online + lvlIn(company, 'mass_media', countryId) * mass;
}

/** Monthly advertising upkeep per unit of market size in one region, from the advertising levels held there. */
export function adUpkeepPerUnit(company: Company, countryId: string): number {
    return (
        lvlIn(company, 'online_ads', countryId) * T.onlineUpkeep +
        lvlIn(company, 'mass_media', countryId) * T.massUpkeep
    );
}

export function awarenessSpeedMult(company: Company, countryId: string): number {
    return 1 + T.womSpeed * lvlIn(company, 'word_of_mouth', countryId);
}

/** Share of the neighbours' average awareness a newly opened market starts with: the best Word of mouth next door counts. */
export function spilloverShare(company: Company, countryId: string): number {
    const near = COUNTRY_BY_ID[countryId].neighbours.filter((id) => company.markets[id]?.present);
    const wom = Math.max(0, ...near.map((id) => lvlIn(company, 'word_of_mouth', id)));
    return Math.min(1, RULES.spilloverAwareness + T.womSpillover * wom);
}

/** Reach plateau added by sales-channel tracks in one market. */
export function reachBonus(company: Company, countryId: string): number {
    const wealthy = isWealthy(COUNTRY_BY_ID[countryId]);
    return (
        lvlIn(company, 'retail', countryId) * (wealthy ? T.channelStrong : T.channelWeak) +
        lvlIn(company, 'distributors', countryId) * (wealthy ? T.channelWeak : T.channelStrong) +
        lvlIn(company, 'direct_store', countryId) * T.directPlateau
    );
}

export function reachSpeedMult(company: Company, countryId: string): number {
    return 1 + T.directSpeed * lvlIn(company, 'direct_store', countryId);
}

// --- Product ---

/** Appeal added by the Engineering (id: design) and Performance tracks in one market. */
export function trackAppeal(company: Company, country: CountryDef): number {
    const wealthy = isWealthy(country);
    return (
        lvl(company, 'design') * (wealthy ? T.appealStrong : T.appealWeak) +
        lvl(company, 'performance') * (wealthy ? T.appealWeak : T.appealStrong)
    );
}

/** The phone's class (0 Essential, 1 Signature, 2 Flagship): how much hardware work is in the phone on sale. */
export function phoneClass(company: Company): number {
    const built = lvl(company, 'design') + lvl(company, 'performance');
    return T.phoneClass.needs.reduce<number>((best, need, i) => (built >= need ? i : best), 0);
}

/** Ecosystem lock-in: a stronger pull in markets the company has sold in for a year or more. */
export function loyaltyMult(company: Company, monthsPresent: number): number {
    return monthsPresent >= 12 ? 1 + T.loyalty * lvl(company, 'ecosystem') : 1;
}

/**
 * How much the phone ages in a month. A platform-minded CTO slows it throughout; the operating system
 * slows it once the phone is past its peak, so it does not hold back a new phone's first months.
 */
export function agingRate(company: Company): number {
    const os = company.product.ageMonths >= T.osAgingFrom ? 1 - T.osAging * lvl(company, 'os') : 1;
    const design = 1 - T.designAging * lvl(company, 'design');
    return (1 - boost(company, 'platform')) * os * design;
}

// --- Operations ---

/**
 * Share of the company unit cost paid for units sold in one region. The player's Cost engineering
 * is regional and applies here; a rival's is already in its company-wide unit cost.
 */
export function regionCostFactor(company: Company, countryId: string): number {
    const engineering = company.isPlayer ? 1 - T.costEngineering * lvlIn(company, 'cost_engineering', countryId) : 1;
    const emerging = isWealthy(COUNTRY_BY_ID[countryId])
        ? 1
        : 1 - T.emergingSaving * lvlIn(company, 'emerging_ops', countryId);
    return engineering * emerging;
}

export function runningCostFactor(company: Company, countryId: string): number {
    return 1 - T.hubSaving * lvlIn(company, 'hubs', countryId);
}

export function upkeepFactor(company: Company, regionId: string): number {
    return 1 - T.automationUpkeep * lvlIn(company, 'automation', regionId);
}

export function expansionFactor(company: Company, regionId: string): number {
    return 1 - T.automationExpansion * lvlIn(company, 'automation', regionId);
}

// --- Governance ---

/**
 * What the bank charges a year. A new company with no controls pays the base rate; Compliance and
 * Audit levels (company-wide averages) and years in business bring it down, to a floor. Auditors'
 * scrutiny adds a penalty on top.
 */
export function annualInterestRate(company: Company, month: number): number {
    const L = RULES.lending;
    const years = Math.min(L.maturityYears, Math.floor(month / 12));
    const earned =
        L.perComplianceLevel * lvl(company, 'compliance') +
        L.perAuditLevel * lvl(company, 'audit') +
        L.perYearInBusiness * years;
    const rate = Math.max(L.minInterestRate, L.baseInterestRate - earned - boost(company, 'banker') / 5);
    return rate + (scrutinyBand(company, 'auditors') >= 2 ? RULES.scrutiny.interestPenalty : 0);
}

/** The parts of the rate, for showing the player why it is what it is. */
export function interestBreakdown(company: Company, month: number): string {
    const L = RULES.lending;
    const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
    const parts = [`${pct(L.baseInterestRate)} for a new company`];
    const c = lvl(company, 'compliance');
    const a = lvl(company, 'audit');
    const years = Math.min(L.maturityYears, Math.floor(month / 12));
    if (c) parts.push(`−${pct(L.perComplianceLevel * c)} Compliance ${c}`);
    if (a) parts.push(`−${pct(L.perAuditLevel * a)} Audit ${a}`);
    if (years)
        parts.push(`−${pct(L.perYearInBusiness * years)} for ${years} year${years === 1 ? '' : 's'} in business`);
    if (scrutinyBand(company, 'auditors') >= 2)
        parts.push(`+${pct(RULES.scrutiny.interestPenalty)} auditors' scrutiny`);
    return parts.join(', ');
}

/** Share of what customers owe that is collected each month. */
export function collectionRate(company: Company): number {
    return Math.min(
        0.95,
        company.collectionRate + (lvl(company, 'audit') >= 2 ? T.auditCollection : 0) + boost(company, 'collector')
    );
}

export function creditMult(company: Company): number {
    const penalty = scrutinyBand(company, 'auditors') >= 3 ? RULES.scrutiny.creditPenalty : 1;
    return (lvl(company, 'audit') >= 3 ? T.auditCreditMult : 1) * penalty;
}

/** Company-wide projects get dearer as the company spreads: each extra market adds to the price of a level. */
export function sizeFactor(company: Company): number {
    return 1 + RULES.trackCostPerMarket * Math.max(0, presentIds(company).length - 1);
}

/** A regional level is priced by the size of its region. */
export function regionScale(countryId: string): number {
    return RULES.regionCost.base + RULES.regionCost.perSize * (COUNTRY_BY_ID[countryId].marketSize / RULES.largeFrom);
}
