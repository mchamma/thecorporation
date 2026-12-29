import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { effectiveAppeal } from './product';
import {
    adCeilingBonus,
    adUpkeepPerUnit,
    awarenessSpeedMult,
    emergingCostFactor,
    hasCombo,
    scrutinyBand,
    isWealthy,
    loyaltyMult,
    reachBonus,
    reachSpeedMult,
    runningCostFactor,
    trackAppeal
} from './tracks';
import type { Company, CountryDef, GameState, MarketPhase, MarketPosition } from './types';

export function modifierProduct(
    state: GameState,
    kind: 'demand' | 'unitCost' | 'purchasingPower' | 'price',
    countryId?: string,
    companyId?: string
): number {
    let m = 1;
    for (const mod of state.modifiers) {
        if (mod.kind !== kind) continue;
        if (mod.countryId && mod.countryId !== countryId) continue;
        if (mod.companyId && mod.companyId !== companyId) continue;
        m *= mod.mult;
    }
    return m;
}

export function localRefPrice(state: GameState, country: CountryDef): number {
    return RULES.refPrice * country.purchasingPower * modifierProduct(state, 'purchasingPower', country.id);
}

/** Price in one market: global positioning, scaled to local purchasing power, plus any local tweak. */
export function marketPrice(company: Company, country: CountryDef, offset?: number): number {
    const steps = offset ?? company.markets[country.id]?.priceOffset ?? 0;
    return Math.round(
        RULES.refPrice *
            country.purchasingPower *
            RULES.pricePositions[company.pricePosition] *
            (1 + RULES.priceOffsetStep * steps)
    );
}

export function refreshPrices(company: Company): void {
    for (const c of COUNTRIES) {
        const pos = company.markets[c.id];
        if (pos.present) pos.price = marketPrice(company, c);
    }
}

export function marketDemand(state: GameState, country: CountryDef): number {
    const growth = Math.pow(1 + country.growth, state.month / 12);
    return Math.round(country.marketSize * growth * modifierProduct(state, 'demand', country.id));
}

export function hasAdBlitz(company: Company, countryId: string): boolean {
    return company.active.some((a) => a.defId === 'advertising' && a.countryId === countryId);
}

/** Awareness buyers actually experience: the slow-moving base plus any ad blitz running here. */
export function effectiveAwareness(company: Company, countryId: string): number {
    const base = company.markets[countryId].awareness;
    return Math.min(0.97, base + (hasAdBlitz(company, countryId) ? RULES.adBlitzAwareness : 0));
}

export function hasTradePromo(company: Company, countryId: string): boolean {
    return company.active.some((a) => a.defId === 'trade_promo' && a.countryId === countryId);
}

/** Reach including any trade promotion running here. */
export function effectiveReach(company: Company, countryId: string): number {
    const base = company.markets[countryId].reach;
    return Math.min(0.95, base + (hasTradePromo(company, countryId) ? RULES.tradePromoReach : 0));
}

/** Customer financing lets buyers stretch to a higher price. */
export function priceTolerance(company: Company, countryId: string): number {
    const premium =
        hasCombo(company, 'premium') && isWealthy(COUNTRY_BY_ID[countryId]) ? RULES.tracks.premiumTolerance : 0;
    return 1 + RULES.local.financeTolerance * localDone(company, 'customer_finance', countryId) + premium;
}

/** Product appeal as buyers in one market see it: lifecycle, local projects and the Product tracks. */
export function localAppeal(company: Company, country: CountryDef): number {
    // A court injunction (law-firm scrutiny in crisis) strips features from the product.
    const injunction = scrutinyBand(company, 'lawsuits') >= 3 ? RULES.scrutiny.appealPenalty : 0;
    return (
        effectiveAppeal(company.product) +
        company.markets[country.id].appealBonus +
        trackAppeal(company, country) -
        injunction
    );
}

/** Relative pull of one company's offer in one market. Zero if not present. */
export function offerScore(state: GameState, company: Company, country: CountryDef): number {
    const pos = company.markets[country.id];
    if (!pos || !pos.present || company.bankrupt) return 0;
    const appeal = localAppeal(company, country) / RULES.appealRef;
    const loyalty = loyaltyMult(company, state.month - pos.enteredMonth);
    const price = pos.price * modifierProduct(state, 'price', country.id, company.id);
    const priceFactor = Math.min(
        RULES.maxPriceFactor,
        Math.pow((localRefPrice(state, country) * priceTolerance(company, country.id)) / price, RULES.priceElasticity)
    );
    return (
        effectiveAwareness(company, country.id) *
        effectiveReach(company, country.id) *
        appeal *
        appeal *
        priceFactor *
        loyalty
    );
}

/**
 * Split each market's demand among the companies present. Local brands and non-consumption
 * always keep a slice (the outside option), so no upgrade guarantees share.
 */
export function allocateDemand(state: GameState): void {
    for (const country of COUNTRIES) {
        const total = marketDemand(state, country);
        state.demand[country.id] = total;
        const scores = state.companies.map((c) => offerScore(state, c, country));
        const denom = scores.reduce((a, b) => a + b, 0) + RULES.outsideOption;
        state.companies.forEach((c, i) => {
            const pos = c.markets[country.id];
            pos.demand = Math.round((total * scores[i]) / denom);
        });
    }
}

export function emptyPosition(): MarketPosition {
    return {
        present: false,
        awareness: 0,
        reach: 0,
        price: 0,
        priceOffset: 0,
        enteredMonth: 0,
        appealBonus: 0,
        demand: 0,
        units: 0,
        revenue: 0,
        profit: 0,
        share: 0
    };
}

/** How many times a local project has been completed in one market. */
export function localDone(company: Company, defId: string, countryId: string): number {
    return company.completed[`${defId}@${countryId}`] ?? 0;
}

/** Monthly cost of running a sales office here; pass the company to include its local tax deal. */
export function countryRunningCost(countryId: string, company?: Company): number {
    const c = COUNTRY_BY_ID[countryId];
    const base = RULES.countryFixedCost + c.marketSize * RULES.countryCostPerUnit;
    const saving = company ? RULES.local.taxDealSaving * localDone(company, 'tax_deal', countryId) : 0;
    return Math.round(base * (1 - saving) * (company ? runningCostFactor(company) : 1));
}

/** Share of the global unit cost paid for units sold here, after local warehouse and assembly savings. */
export function localCostFactor(company: Company, countryId: string): number {
    return (
        (1 - RULES.local.warehouseSaving * localDone(company, 'warehouse', countryId)) *
        (1 - RULES.local.assemblySaving * localDone(company, 'assembly', countryId)) *
        emergingCostFactor(company, countryId)
    );
}

export function presentMarkets(company: Company): string[] {
    return COUNTRIES.filter((c) => company.markets[c.id].present).map((c) => c.id);
}

// --- Global tier: the engine that grows every market over time ---

export function awarenessCeiling(company: Company, countryId?: string): number {
    const local = countryId ? RULES.local.brandPartnerCeiling * localDone(company, 'brand_partner', countryId) : 0;
    return Math.min(0.95, RULES.baseAwareness + adCeilingBonus(company, countryId) + local);
}

export function awarenessRate(company: Company): number {
    return RULES.awarenessGrowth * awarenessSpeedMult(company);
}

export function reachPlateau(company: Company, countryId?: string): number {
    const local = countryId ? RULES.local.flagshipPlateau * localDone(company, 'flagship', countryId) : 0;
    // Regulators in crisis restrict how widely the product may be sold.
    const restricted = scrutinyBand(company, 'regulators') >= 3 ? RULES.scrutiny.reachPenalty : 0;
    return Math.max(0.1, Math.min(0.95, RULES.reachPlateau + reachBonus(company, countryId) + local) - restricted);
}

export function reachSpeed(company: Company): number {
    return RULES.reachGrowth * reachSpeedMult(company);
}

/** Monthly upkeep of the advertising levels held: scales with the size of the markets you sell in. */
export function marketingCost(company: Company): number {
    let size = 0;
    for (const c of COUNTRIES) if (company.markets[c.id].present) size += c.marketSize;
    return Math.round(size * adUpkeepPerUnit(company));
}

/** Total size of the markets a company sells in, the base for advertising upkeep. */
export function presentMarketSize(company: Company): number {
    let size = 0;
    for (const c of COUNTRIES) if (company.markets[c.id].present) size += c.marketSize;
    return size;
}

/** One month of organic growth: awareness drifts to its ceiling, reach follows an S-curve. */
export function growMarkets(company: Company, blocker?: Company): void {
    const rate = awarenessRate(company);
    const baseSpeed = reachSpeed(company);
    for (const id of presentMarkets(company)) {
        const pos = company.markets[id];
        const ceiling = awarenessCeiling(company, id);
        const plateau = reachPlateau(company, id);
        // A rival's exclusive deals slow reach in the markets that rival sells in.
        const speed = blocker?.markets[id].present ? baseSpeed * RULES.tracks.legalRivalReach : baseSpeed;
        if (pos.awareness < ceiling) pos.awareness += (ceiling - pos.awareness) * rate;
        else pos.awareness -= (pos.awareness - ceiling) * RULES.awarenessDecay;
        if (pos.reach < plateau) {
            pos.reach = Math.min(plateau, pos.reach + speed * (pos.reach + 0.05) * (1 - pos.reach / plateau));
        } else if (pos.reach > plateau) {
            // A lowered cap (regulatory restriction) pulls reach back down over time.
            pos.reach -= (pos.reach - plateau) * 0.1;
        }
    }
}

export const PHASES: MarketPhase[] = ['Entering', 'Growing', 'Established', 'Saturated'];

export function marketPhase(company: Company, countryId: string): MarketPhase {
    const ratio = company.markets[countryId].reach / reachPlateau(company, countryId);
    if (ratio < 0.3) return 'Entering';
    if (ratio < 0.75) return 'Growing';
    if (ratio < 0.97) return 'Established';
    return 'Saturated';
}

// --- Regional spillover: being known next door makes a new market easier to open ---

/** Average awareness across the neighbouring markets this company already sells in. */
export function regionalAwareness(company: Company, countryId: string): number {
    const near = COUNTRY_BY_ID[countryId].neighbours
        .map((id) => COUNTRY_BY_ID[id])
        .filter((c) => company.markets[c.id].present);
    if (!near.length) return 0;
    return near.reduce((sum, c) => sum + company.markets[c.id].awareness, 0) / near.length;
}

export function isPrimed(company: Company, countryId: string): boolean {
    return !company.markets[countryId].present && regionalAwareness(company, countryId) > 0;
}

// --- Local tier: department actions in one country, run by a few shared project teams ---

export function localProjectsRunning(company: Company): number {
    return company.active.filter((a) => a.countryId && a.defId !== 'entry').length;
}
