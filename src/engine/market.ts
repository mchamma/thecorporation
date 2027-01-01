import { COUNTRIES, COUNTRY_BY_ID } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { datedPenalty, effectiveAppeal } from './product';
import { boost, poachBoost } from './officers';
import { teamKey, teamSize } from './staff';
import {
    adCeilingBonus,
    adUpkeepPerUnit,
    awarenessSpeedMult,
    phoneClass,
    lvlIn,
    regionCostFactor,
    scrutinyBand,
    loyaltyMult,
    reachBonus,
    reachSpeedMult,
    runningCostFactor,
    trackAppeal,
    costIndex
} from './tracks';
import type { Company, CountryDef, DemandDrivers, GameState, MarketPhase, MarketPosition } from './types';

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

/** Awareness buyers actually experience. */
export function effectiveAwareness(company: Company, countryId: string): number {
    return Math.min(0.97, company.markets[countryId].awareness);
}

export function effectiveReach(company: Company, countryId: string): number {
    return Math.min(0.95, company.markets[countryId].reach);
}

/** How far above the reference price buyers here will go. */
export function priceTolerance(company: Company, countryId: string): number {
    // A better class of phone holds a higher price, in every market.
    void countryId;
    return 1 + RULES.tracks.phoneClass.tolerance[phoneClass(company)];
}

/** Product appeal as buyers in one market see it: lifecycle and the Product tracks. */
export function localAppeal(company: Company, country: CountryDef): number {
    // A court injunction (law-firm scrutiny in crisis) strips features from the product.
    const injunction = scrutinyBand(company, 'lawsuits') >= 3 ? RULES.scrutiny.appealPenalty : 0;
    return (
        effectiveAppeal(company.product) -
        // A newer phone from anyone else makes this one look dated.
        datedPenalty(company.genBehind) +
        company.markets[country.id].appealBonus +
        trackAppeal(company, country) -
        injunction
    );
}

/** What one company's offer in one market is made of. Each part multiplies into its pull on buyers. */
export interface OfferParts {
    awareness: number;
    reach: number;
    /** Product appeal against the reference phone (1 = on par); it counts twice over. */
    appeal: number;
    price: number;
    priceFactor: number;
    /** The phone's class (index into the class names): a better class holds a higher price. */
    phoneClass: number;
    loyalty: number;
}

/** The parts of a company's offer in a market it sells in: the same figures the split of demand uses. */
export function offerParts(state: GameState, company: Company, country: CountryDef): OfferParts | null {
    const pos = company.markets[country.id];
    if (!pos || !pos.present || company.bankrupt) return null;
    const price = pos.price * modifierProduct(state, 'price', country.id, company.id);
    return {
        awareness: effectiveAwareness(company, country.id),
        reach: effectiveReach(company, country.id),
        appeal: localAppeal(company, country) / RULES.appealRef,
        price,
        priceFactor: Math.min(
            RULES.maxPriceFactor,
            Math.pow(
                (localRefPrice(state, country) * priceTolerance(company, country.id)) / price,
                RULES.priceElasticity
            )
        ),
        phoneClass: phoneClass(company),
        loyalty: loyaltyMult(company, state.month - pos.enteredMonth)
    };
}

/** Relative pull of one company's offer in one market. Zero if not present. */
export function offerScore(state: GameState, company: Company, country: CountryDef): number {
    const o = offerParts(state, company, country);
    if (!o) return 0;
    return (
        o.awareness *
        o.reach *
        o.appeal *
        o.appeal *
        o.priceFactor *
        o.loyalty *
        // A rival that hired one of the player's officers sells a little better for a while.
        poachBoost(state, company)
    );
}

/** Each factor of the player's offer in one region, with the rivals it is up against. */
export function demandDrivers(state: GameState, company: Company, country: CountryDef): DemandDrivers {
    const pos = company.markets[country.id];
    const price = pos.price * modifierProduct(state, 'price', country.id, company.id);
    const expected = localRefPrice(state, country);
    const rivalOffers = state.companies
        .filter((c) => c.id !== company.id && c.markets[country.id].present && !c.bankrupt)
        .map((c) => ({
            name: c.name,
            price: Math.round(c.markets[country.id].price * modifierProduct(state, 'price', country.id, c.id)),
            pull: offerScore(state, c, country)
        }));
    return {
        market: marketDemand(state, country),
        awareness: effectiveAwareness(company, country.id),
        reach: effectiveReach(company, country.id),
        appeal: localAppeal(company, country) / RULES.appealRef,
        price: Math.round(price),
        expected: Math.round(expected),
        priceFactor: Math.min(
            RULES.maxPriceFactor,
            Math.pow((expected * priceTolerance(company, country.id)) / price, RULES.priceElasticity)
        ),
        loyalty: loyaltyMult(company, state.month - pos.enteredMonth),
        rivals: rivalOffers.reduce((sum, r) => sum + r.pull, 0),
        rivalOffers
    };
}

/** The demand a set of drivers gives. Swap one driver for an older value to see what its change was worth. */
export function demandFrom(d: DemandDrivers): number {
    const pull = d.awareness * d.reach * d.appeal * d.appeal * d.priceFactor * d.loyalty;
    return (d.market * pull) / (pull + d.rivals + RULES.outsideOption);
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
            // Keep the player's working, so the region panel can say why demand moved.
            if (c.isPlayer && pos.present) pos.drivers = demandDrivers(state, c, country);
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
        owners: 0,
        wordOfMouth: 0,
        factories: 0,
        lines: 0,
        shifts: 0,
        capacity: 0,
        inventory: 0,
        forecast: 0,
        transfer: RULES.supply.shipFromHomeByDefault,
        produced: 0,
        shipped: 0,
        demand: 0,
        units: 0,
        revenue: 0,
        profit: 0,
        share: 0
    };
}

/**
 * Monthly cost of selling here: a fixed office plus a sales network that grows with the phones you
 * sell. Pass the company to use its sales and its Regional hubs saving; without one this is the
 * office alone.
 */
export function countryRunningCost(countryId: string, company?: Company): number {
    const c = COUNTRY_BY_ID[countryId];
    const sold = company ? company.markets[countryId].units : 0;
    const base = RULES.countryFixedCost * costIndex(c.id) + sold * RULES.countryCostPerUnit;
    return Math.round(base * (company ? runningCostFactor(company, countryId) : 1));
}

/** Share of the global unit cost paid for units sold here, after local warehouse and assembly savings. */
export function localCostFactor(company: Company, countryId: string): number {
    return regionCostFactor(company, countryId);
}

export function presentMarkets(company: Company): string[] {
    return COUNTRIES.filter((c) => company.markets[c.id].present).map((c) => c.id);
}

// --- Global tier: the engine that grows every market over time ---

export function awarenessCeiling(company: Company, countryId: string): number {
    return Math.min(0.95, RULES.baseAwareness + adCeilingBonus(company, countryId));
}

export function awarenessRate(company: Company, countryId: string): number {
    return RULES.awarenessGrowth * awarenessSpeedMult(company, countryId) * (1 + boost(company, 'brand'));
}

export function reachPlateau(company: Company, countryId: string): number {
    // Regulators in crisis restrict how widely the product may be sold.
    const restricted = scrutinyBand(company, 'regulators') >= 3 ? RULES.scrutiny.reachPenalty : 0;
    return Math.max(0.1, Math.min(0.95, RULES.reachPlateau + reachBonus(company, countryId)) - restricted);
}

export function reachSpeed(company: Company, countryId: string): number {
    return RULES.reachGrowth * reachSpeedMult(company, countryId) * (1 + boost(company, 'channels'));
}

/** Monthly upkeep of the advertising levels held: scales with the size of the markets you sell in. */
export function marketingCost(company: Company): number {
    let cost = 0;
    // Media is priced locally, like wages.
    for (const c of COUNTRIES)
        if (company.markets[c.id].present) cost += c.marketSize * adUpkeepPerUnit(company, c.id) * costIndex(c.id);
    return Math.round(cost * (1 - boost(company, 'lean_ads')));
}

/** Total size of the markets a company sells in, the base for advertising upkeep. */
export function presentMarketSize(company: Company): number {
    let size = 0;
    for (const c of COUNTRIES) if (company.markets[c.id].present) size += c.marketSize;
    return size;
}

/**
 * Word of mouth: awareness that owners add in a month. It grows with the share of the market that
 * owns your phone and with how good the phone is, and the Word of mouth track multiplies it.
 */
export function wordOfMouthGain(company: Company, countryId: string): number {
    const country = COUNTRY_BY_ID[countryId];
    const owners = company.markets[countryId].owners;
    if (owners <= 0) return 0;
    const liked = localAppeal(company, country) / RULES.appealRef;
    return (
        RULES.organic.wordOfMouthSpread * (owners / country.marketSize) * liked * awarenessSpeedMult(company, countryId)
    );
}

/** One month of organic growth: owners spread the word, awareness drifts to its ceiling, reach follows an S-curve. */
export function growMarkets(company: Company, blocker?: Company): void {
    for (const id of presentMarkets(company)) {
        const pos = company.markets[id];
        const ceiling = awarenessCeiling(company, id);
        const plateau = reachPlateau(company, id);
        const rate = awarenessRate(company, id);
        // Exclusive deals (the blocker's Legal level 3 in this region) slow everyone else's reach here.
        // This month's buyers become owners; old phones are replaced over time.
        pos.owners = pos.owners * (1 - 1 / RULES.organic.ownerMonths) + pos.units;
        // Anyone can buy from your own web store, so reach never starts from nothing.
        pos.reach = Math.max(pos.reach, RULES.organic.webStoreReach);
        const blocked = !!blocker && blocker.markets[id].present && lvlIn(blocker, 'legal', id) >= 3;
        const speed = reachSpeed(company, id) * (blocked ? RULES.tracks.legalRivalReach : 1);
        if (pos.awareness < ceiling) pos.awareness += (ceiling - pos.awareness) * rate;
        else pos.awareness -= (pos.awareness - ceiling) * RULES.awarenessDecay;
        // Owners talk: a push on top of the drift, up to the same ceiling.
        const talk = Math.min(wordOfMouthGain(company, id), Math.max(0, ceiling - pos.awareness));
        pos.awareness += talk;
        pos.wordOfMouth = talk;
        // Shops and distributors need someone to sign them up: with no Marketing people here, only the web store sells.
        const selling = !company.isPlayer || teamSize(company, teamKey('growth', id)) > 0;
        if (!selling) {
            pos.reach = Math.max(RULES.organic.webStoreReach, pos.reach * (1 - RULES.organic.unstaffedReachLoss));
        } else if (pos.reach < plateau) {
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
