import { COUNTRY_BY_ID, REGULATED_IDS } from '../data/countries';
import { COMBOS, type ComboDef } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import type { Company, CountryDef, ScrutinyKind, TrackId } from './types';

const T = RULES.tracks;

/** Level (0-3) a company holds in a track. */
export function lvl(company: Company, id: TrackId): number {
    return company.completed[id] ?? 0;
}

export function isWealthy(country: CountryDef): boolean {
    return country.purchasingPower >= RULES.wealthyFrom;
}

export function isLarge(country: CountryDef): boolean {
    return country.marketSize >= RULES.largeFrom;
}

export function isRegulated(countryId: string): boolean {
    return REGULATED_IDS.has(countryId);
}

export function hasCombo(company: Company, id: ComboDef['id']): boolean {
    const combo = COMBOS.find((c) => c.id === id)!;
    return combo.needs.every(([track, level]) => lvl(company, track) >= level);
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
export function adCeilingBonus(company: Company, countryId?: string): number {
    if (company.marketingPaused) return 0;
    const c = countryId ? COUNTRY_BY_ID[countryId] : undefined;
    const online = c && isWealthy(c) ? T.adStrong : T.adWeak;
    const mass = c && isLarge(c) ? T.adStrong : T.adWeak;
    return lvl(company, 'online_ads') * online + lvl(company, 'mass_media') * mass;
}

/** Monthly advertising upkeep per unit of market size, from the advertising levels held. */
export function adUpkeepPerUnit(company: Company): number {
    return lvl(company, 'online_ads') * T.onlineUpkeep + lvl(company, 'mass_media') * T.massUpkeep;
}

export function awarenessSpeedMult(company: Company): number {
    return 1 + T.womSpeed * lvl(company, 'word_of_mouth');
}

/** Share of the regional average awareness a newly opened market starts with. */
export function spilloverShare(company: Company): number {
    return Math.min(1, RULES.spilloverAwareness + T.womSpillover * lvl(company, 'word_of_mouth'));
}

/** Reach plateau added by sales-channel tracks in one market. */
export function reachBonus(company: Company, countryId?: string): number {
    const c = countryId ? COUNTRY_BY_ID[countryId] : undefined;
    const wealthy = !!c && isWealthy(c);
    const emerging = !!c && !isWealthy(c);
    return (
        lvl(company, 'retail') * (wealthy ? T.channelStrong : T.channelWeak) +
        lvl(company, 'distributors') * (emerging ? T.channelStrong : T.channelWeak) +
        lvl(company, 'direct_store') * T.directPlateau
    );
}

export function reachSpeedMult(company: Company): number {
    return 1 + T.directSpeed * lvl(company, 'direct_store');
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

/** Ecosystem lock-in: a stronger pull in markets the company has sold in for a year or more. */
export function loyaltyMult(company: Company, monthsPresent: number): number {
    return monthsPresent >= 12 ? 1 + T.loyalty * lvl(company, 'ecosystem') : 1;
}

// --- Operations ---

export function emergingCostFactor(company: Company, countryId: string): number {
    return isWealthy(COUNTRY_BY_ID[countryId]) ? 1 : 1 - T.emergingSaving * lvl(company, 'emerging_ops');
}

export function runningCostFactor(company: Company): number {
    return 1 - T.hubSaving * lvl(company, 'hubs');
}

export function upkeepFactor(company: Company): number {
    return 1 - T.automationUpkeep * lvl(company, 'automation');
}

export function expansionFactor(company: Company): number {
    return 1 - T.automationExpansion * lvl(company, 'automation');
}

// --- Governance ---

export function annualInterestRate(company: Company): number {
    const base = lvl(company, 'audit') >= 1 ? T.auditInterestRate : RULES.interestRate;
    return base + (scrutinyBand(company, 'auditors') >= 2 ? RULES.scrutiny.interestPenalty : 0);
}

export function creditMult(company: Company): number {
    const penalty = scrutinyBand(company, 'auditors') >= 3 ? RULES.scrutiny.creditPenalty : 1;
    return (lvl(company, 'audit') >= 2 ? T.auditCreditMult : 1) * penalty;
}

/** Projects get dearer as the company spreads: each extra market adds to the price of a track level. */
export function sizeFactor(company: Company): number {
    let present = 0;
    for (const id in company.markets) if (company.markets[id].present) present += 1;
    return 1 + RULES.trackCostPerMarket * Math.max(0, present - 1);
}
