import { COUNTRY_BY_ID } from '../data/countries';
import { LOCAL_ACTION_IDS, INITIATIVE_BY_ID } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { localProjectsRunning, isPrimed, marketPrice, regionalAwareness } from './market';
import { nextRandom } from './random';
import { getPlayer } from './scoring';
import { expansionFactor, hasCombo, isRegulated, lvl, scrutinyBand, sizeFactor, spilloverShare } from './tracks';
import type { ActiveInitiative, Company, GameEvent, GameState, InitiativeDef, InitiativeEffect } from './types';

const CAPACITY_UNIT_COST = 220;
const T = RULES.tracks;

function key(def: InitiativeDef, countryId?: string): string {
    return def.scope === 'country' ? `${def.id}@${countryId}` : def.id;
}

export function timesCompleted(company: Company, defId: InitiativeEffect, countryId?: string): number {
    return company.completed[key(INITIATIVE_BY_ID[defId], countryId)] ?? 0;
}

export function capacityAddition(company: Company): number {
    return Math.max(4000, Math.round(company.capacity * 0.5));
}

/** Cost of the next step: the next level for a track, the next run for anything else. */
export function initiativeCost(company: Company, defId: InitiativeEffect, countryId?: string): number {
    const def = INITIATIVE_BY_ID[defId];
    let cost: number;
    if (def.id === 'capacity') {
        cost = capacityAddition(company) * CAPACITY_UNIT_COST * expansionFactor(company);
    } else if (def.levels) {
        const next = def.levels[Math.min(timesCompleted(company, defId), def.levels.length - 1)];
        cost = next.cost * sizeFactor(company);
    } else {
        cost = def.baseCost * (1 + (def.repeatScale ?? 0) * timesCompleted(company, defId, countryId));
        if (def.scope === 'country' && countryId) cost *= 1 + COUNTRY_BY_ID[countryId].marketSize / RULES.localCostSize;
    }
    if (def.id === 'entry') {
        // Regional spillover: opening next door to a market you already sell in is cheaper.
        if (countryId && isPrimed(company, countryId)) cost *= 1 - RULES.spilloverDiscount;
        if (lvl(company, 'compliance') >= 1) cost *= 1 - T.complianceEntryDiscount;
    }
    if (def.id === 'tax_deal') cost *= 1 - T.complianceDealDiscount * lvl(company, 'compliance');
    if ((def.id === 'warehouse' || def.id === 'assembly') && hasCombo(company, 'lean')) cost *= 1 - T.leanDiscount;
    return Math.round(cost / 1000) * 1000;
}

/** Months the next step takes for this company. */
export function initiativeDuration(company: Company, defId: InitiativeEffect): number {
    const def = INITIATIVE_BY_ID[defId];
    if (def.levels) return def.levels[Math.min(timesCompleted(company, defId), def.levels.length - 1)].duration;
    if (def.id === 'entry' && lvl(company, 'compliance') >= 3) return Math.max(1, def.duration - 1);
    return def.duration;
}

export function isLocalAction(defId: InitiativeEffect): boolean {
    return LOCAL_ACTION_IDS.includes(defId);
}

/** Returns null when the initiative can start, otherwise the reason it cannot. */
export function initiativeBlocker(company: Company, defId: InitiativeEffect, countryId?: string): string | null {
    const def = INITIATIVE_BY_ID[defId];
    if (!def) return 'Unknown initiative';
    if (def.scope === 'country') {
        if (!countryId || !COUNTRY_BY_ID[countryId]) return 'Select a playable market';
        const present = company.markets[countryId].present;
        if (def.id === 'entry' && present) return 'Already operating here';
        if (def.id !== 'entry' && !present) return 'Enter this market first';
        if (def.id === 'entry' && isRegulated(countryId) && lvl(company, 'compliance') < 2)
            return 'Regulated market: needs Compliance level 2';
        if (def.id === 'entry' && scrutinyBand(company, 'regulators') >= 2)
            return 'Regulators have frozen new market entries (scrutiny 60+)';
    }
    if (company.active.some((a) => a.defId === defId && a.countryId === countryId)) return 'Already in progress';
    const done = timesCompleted(company, defId, countryId);
    if (def.maxTimes !== undefined && done >= def.maxTimes) return def.levels ? 'Fully upgraded' : 'Completed';
    for (const req of def.requires ?? []) {
        if (timesCompleted(company, req, countryId) < 1) return `Requires ${INITIATIVE_BY_ID[req].name}`;
    }
    if (isLocalAction(defId)) {
        // Local actions share a few project teams instead of the department project limit.
        if (localProjectsRunning(company) >= RULES.maxLocalProjects)
            return `All ${RULES.maxLocalProjects} local project teams are busy`;
    } else {
        const busy = company.active.filter(
            (a) => !isLocalAction(a.defId) && INITIATIVE_BY_ID[a.defId].dept === def.dept
        );
        if (busy.length >= RULES.maxActivePerDept)
            return `${def.dept} team is at capacity (${RULES.maxActivePerDept} projects)`;
    }
    const cost = initiativeCost(company, defId, countryId);
    // The player's departments can only commit what is in their fund.
    if (company.isPlayer && cost > budgetLeft(company, def.dept)) {
        const left = Math.round(budgetLeft(company, def.dept) / 1000);
        return `Over budget: ${def.dept} has $${left.toLocaleString('en-US')}k available`;
    }
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

export function startInitiative(
    state: GameState,
    company: Company,
    defId: InitiativeEffect,
    countryId?: string
): string | null {
    const blocker = initiativeBlocker(company, defId, countryId);
    if (blocker) return blocker;
    const def = INITIATIVE_BY_ID[defId];
    const cost = initiativeCost(company, defId, countryId);
    let months = initiativeDuration(company, defId);
    // The player's patents slow down rival product work.
    if (!company.isPlayer && def.dept === 'product' && def.levels && lvl(getPlayer(state), 'legal') >= 1) {
        months = Math.ceil(months * (1 + T.legalPatentDelay));
    }
    // Lawsuits tie up the product teams.
    if (def.dept === 'product' && def.levels && scrutinyBand(company, 'lawsuits') >= 2) {
        months = Math.ceil(months * (1 + RULES.scrutiny.projectDelay));
    }
    company.cash -= cost;
    company.monthSpend += cost;
    spendFrom(company, def.dept, cost);
    company.active.push({
        uid: state.nextUid++,
        defId,
        countryId: def.scope === 'country' ? countryId : undefined,
        monthsLeft: months,
        total: months,
        cost
    });
    return null;
}

function complete(state: GameState, company: Company, a: ActiveInitiative, events: GameEvent[]): void {
    const def = INITIATIVE_BY_ID[a.defId];
    const k = key(def, a.countryId);
    company.completed[k] = (company.completed[k] ?? 0) + 1;
    const level = company.completed[k];
    const pos = a.countryId ? company.markets[a.countryId] : undefined;
    const where = a.countryId ? COUNTRY_BY_ID[a.countryId].name : '';
    let text = def.levels ? def.levels[level - 1].desc || def.desc : '';

    switch (a.defId) {
        case 'advertising':
            text = `The ad blitz in ${where} has ended. Awareness settles back to its usual level.`;
            break;
        case 'trade_promo':
            text = `The trade promotion in ${where} has ended. Reach settles back to its usual level.`;
            break;
        case 'brand_partner':
            text = `Your partnership in ${where} is live. Awareness can now build higher here.`;
            break;
        case 'service_centre':
            pos!.appealBonus += RULES.local.serviceAppeal;
            text = `The service centre in ${where} is open.`;
            break;
        case 'flagship':
            text = `Flagship stores are open in ${where}. Reach can now grow higher here.`;
            break;
        case 'warehouse':
            text = `The distribution centre in ${where} is running. Units sold here now cost less.`;
            break;
        case 'assembly':
            text = `The assembly plant in ${where} is running. Units sold here now cost much less.`;
            break;
        case 'tax_deal':
            text = `Incentives agreed in ${where}. Running costs here are lower.`;
            break;
        case 'customer_finance':
            text = `Instalment plans are available in ${where}. Buyers accept higher prices.`;
            break;
        case 'localization':
            pos!.appealBonus += RULES.local.localizeAppeal;
            text = `The localized product is on shelves in ${where}.`;
            break;
        case 'nextgen': {
            company.product = {
                generation: company.product.generation + 1,
                baseAppeal: Math.min(97, company.product.baseAppeal + 8 + 5 * nextRandom(state)),
                ageMonths: 0
            };
            const writeOff = Math.floor(company.inventory / 2);
            company.inventory -= writeOff;
            company.pendingWriteOff += writeOff * company.unitCost;
            text = `Generation ${company.product.generation} launched.`;
            break;
        }
        case 'entry':
            pos!.present = true;
            pos!.reach = Math.max(pos!.reach, RULES.entryReach * (hasCombo(company, 'viral') ? 2 : 1));
            pos!.awareness = Math.max(
                RULES.entryAwareness,
                spilloverShare(company) * regionalAwareness(company, a.countryId!)
            );
            pos!.enteredMonth = state.month;
            pos!.price = marketPrice(company, COUNTRY_BY_ID[a.countryId!]);
            text = `Now selling in ${where}. Reach and awareness will build from here.`;
            break;
        case 'capacity':
            company.capacity += capacityAdditionFor(a.cost, company);
            text = `Capacity is now ${company.capacity.toLocaleString('en-US')} units a month.`;
            break;
        case 'supply':
            company.supplyResilience += 1;
            break;
        case 'cost_engineering':
            company.unitCost = Math.round(company.unitCost * (1 - T.costEngineering));
            text = `Unit cost is down to $${company.unitCost}.`;
            break;
        case 'audit':
            if (level === 3) company.collectionRate = Math.min(0.95, company.collectionRate + T.auditCollection);
            break;
    }

    if (!company.isPlayer && a.defId !== 'entry' && a.defId !== 'nextgen') return;
    const label =
        def.levels && a.defId !== 'nextgen' ? `${def.name} level ${level}: ${def.levels[level - 1].name}` : def.name;
    events.push({
        month: state.month,
        kind: !company.isPlayer ? 'rival' : def.temporary ? 'info' : 'good',
        title: !company.isPlayer
            ? `${company.name}: ${def.name}`
            : def.temporary
              ? `${def.name} over`
              : `${label} — done`,
        text: company.isPlayer ? text : where ? `${company.name} — ${where}.` : text,
        countryId: a.countryId
    });
}

/** Units of capacity a finished expansion adds: what was paid for at the price when it started. */
function capacityAdditionFor(cost: number, company: Company): number {
    return Math.round(cost / (CAPACITY_UNIT_COST * expansionFactor(company)));
}

export function progressInitiatives(state: GameState, events: GameEvent[]): void {
    for (const company of state.companies) {
        if (company.bankrupt) continue;
        const remaining: ActiveInitiative[] = [];
        for (const a of company.active) {
            a.monthsLeft -= 1;
            if (a.monthsLeft <= 0) complete(state, company, a, events);
            else remaining.push(a);
        }
        company.active = remaining;
    }
}
