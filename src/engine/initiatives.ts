import { COUNTRY_BY_ID } from '../data/countries';
import { crewOn, openTeams, skillName, skillOf, teamFor, teamProjects, teamSize } from './staff';
import { INITIATIVE_BY_ID } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { isPrimed, marketPrice, regionalAwareness } from './market';
import { nextRandom } from './random';
import { getPlayer } from './scoring';
import {
    expansionFactor,
    hasCombo,
    isRegionalTrack,
    isRegulated,
    isWealthy,
    lvl,
    regionScale,
    scrutinyBand,
    sizeFactor,
    spilloverShare
} from './tracks';
import type { ActiveInitiative, Company, GameEvent, GameState, InitiativeDef, InitiativeEffect } from './types';

const CAPACITY_UNIT_COST = RULES.supply.expansionCostPerUnit;
const T = RULES.tracks;

function key(def: InitiativeDef, company: Company, countryId?: string): string {
    return def.scope === 'country' || (company.isPlayer && isRegionalTrack(def)) ? `${def.id}@${countryId}` : def.id;
}

export function timesCompleted(company: Company, defId: InitiativeEffect, countryId?: string): number {
    return company.completed[key(INITIATIVE_BY_ID[defId], company, countryId)] ?? 0;
}

/** Units a capacity expansion adds: a share of the factory it extends (the player's are regional). */
export function capacityAddition(company: Company, countryId?: string): number {
    const now = company.isPlayer && countryId ? company.markets[countryId].capacity : company.capacity;
    return Math.max(RULES.supply.minExpansionUnits, Math.round(now * RULES.supply.expansionShare));
}

/** Cost of the next step: the next level for a track, the next run for anything else. */
export function initiativeCost(company: Company, defId: InitiativeEffect, countryId?: string): number {
    const def = INITIATIVE_BY_ID[defId];
    let cost: number;
    if (def.id === 'capacity') {
        cost =
            capacityAddition(company, countryId) *
            CAPACITY_UNIT_COST *
            expansionFactor(company, countryId ?? company.homeId);
    } else if (def.levels) {
        const next = def.levels[Math.min(timesCompleted(company, defId, countryId), def.levels.length - 1)];
        // A regional level is priced by its region; a company-wide one by how far the company has spread.
        cost =
            next.cost *
            (company.isPlayer && isRegionalTrack(def) && countryId ? regionScale(countryId) : sizeFactor(company));
    } else {
        cost = def.baseCost * (1 + (def.repeatScale ?? 0) * timesCompleted(company, defId, countryId));
        if (def.scope === 'country' && countryId) cost *= 1 + COUNTRY_BY_ID[countryId].marketSize / RULES.localCostSize;
    }
    if (def.id === 'entry') {
        // Regional spillover: opening next door to a market you already sell in is cheaper.
        if (countryId && isPrimed(company, countryId)) cost *= 1 - RULES.spilloverDiscount;
        if (lvl(company, 'compliance') >= 1) cost *= 1 - T.complianceEntryDiscount;
    }
    if (def.id === 'capacity' && hasCombo(company, 'lean', company.isPlayer ? countryId : undefined))
        cost *= 1 - T.leanDiscount;
    return Math.round(cost / 1000) * 1000;
}

/** The crew and months the next step is planned for. */
export function actionPlan(
    company: Company,
    defId: InitiativeEffect,
    countryId?: string
): { skill: number; people: number; months: number } {
    const def = INITIATIVE_BY_ID[defId];
    if (def.levels) {
        const next = def.levels[Math.min(timesCompleted(company, defId, countryId), def.levels.length - 1)];
        return { skill: next.skill, people: next.people, months: next.duration };
    }
    const faster = def.id === 'entry' && lvl(company, 'compliance') >= 3;
    return { skill: def.skill, people: def.people, months: faster ? Math.max(1, def.duration - 1) : def.duration };
}

/**
 * Months the next step would take this company if started now: the work (people × months) divided by
 * the people the team could put on it alongside what it already runs.
 */
export function initiativeDuration(company: Company, defId: InitiativeEffect, countryId?: string): number {
    const plan = actionPlan(company, defId, countryId);
    if (!company.isPlayer) return plan.months;
    const team = teamFor(company, defId, countryId);
    const crew = crewOn(company, team, plan.people, teamProjects(company, team).length + 1);
    return crew > 0 ? Math.max(1, Math.ceil((plan.months * plan.people) / crew - 1e-9)) : plan.months;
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
        if (def.id === 'entry' && lvl(company, 'compliance') < 1)
            return 'Needs Compliance level 1 before expanding abroad';
        if (def.id === 'entry' && scrutinyBand(company, 'regulators') >= 2)
            return 'Regulators have frozen new market entries (scrutiny 60+)';
    }
    const regional = company.isPlayer && isRegionalTrack(def);
    if (regional) {
        if (!countryId || !COUNTRY_BY_ID[countryId]) return 'Pick a region';
        if (!company.markets[countryId].present) return 'Enter this market first';
        if (def.id === 'emerging_ops' && isWealthy(COUNTRY_BY_ID[countryId])) return 'Only for emerging regions';
    }
    const where = def.scope === 'country' || regional ? countryId : undefined;
    if (company.active.some((a) => a.defId === defId && a.countryId === where)) return 'Already in progress';
    const done = timesCompleted(company, defId, countryId);
    if (def.maxTimes !== undefined && done >= def.maxTimes) return def.levels ? 'Fully upgraded' : 'Completed';
    for (const req of def.requires ?? []) {
        if (timesCompleted(company, req, countryId) < 1) return `Requires ${INITIATIVE_BY_ID[req].name}`;
    }
    // The team must be skilled enough for the level and big enough for the crew, and can only split itself so many ways.
    if (company.isPlayer) {
        const team = teamFor(company, defId, where);
        const { skill, people: need } = actionPlan(company, defId, countryId);
        if (skillOf(company, team) < skill)
            return `Needs a ${skillName(skill)} team (this one is ${skillName(skillOf(company, team))})`;
        if (teamSize(company, team) < need) return `Needs a team of ${need} (this one has ${teamSize(company, team)})`;
        if (teamProjects(company, team).length >= RULES.staff.maxParallel)
            return `This team is already running ${RULES.staff.maxParallel} projects`;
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
    const plan = actionPlan(company, defId, countryId);
    let months = plan.months;
    // The player's patents slow down rival product work.
    if (!company.isPlayer && def.dept === 'product' && def.levels && lvl(getPlayer(state), 'legal') >= 1) {
        months *= 1 + T.legalPatentDelay;
    }
    // Lawsuits tie up the product teams.
    if (def.dept === 'product' && def.levels && scrutinyBand(company, 'lawsuits') >= 2) {
        months *= 1 + RULES.scrutiny.projectDelay;
    }
    company.cash -= cost;
    company.monthSpend += cost;
    spendFrom(company, def.dept, cost);
    const work = months * plan.people;
    company.active.push({
        uid: state.nextUid++,
        defId,
        countryId: def.scope === 'country' || (company.isPlayer && isRegionalTrack(def)) ? countryId : undefined,
        work,
        total: work,
        people: plan.people,
        cost
    });
    return null;
}

function complete(state: GameState, company: Company, a: ActiveInitiative, events: GameEvent[]): void {
    const def = INITIATIVE_BY_ID[a.defId];
    const k = key(def, company, a.countryId);
    company.completed[k] = (company.completed[k] ?? 0) + 1;
    const level = company.completed[k];
    const pos = a.countryId ? company.markets[a.countryId] : undefined;
    const where = a.countryId ? COUNTRY_BY_ID[a.countryId].name : '';
    let text = def.levels ? def.levels[level - 1].desc || def.desc : '';

    switch (a.defId) {
        case 'nextgen': {
            company.product = {
                generation: company.product.generation + 1,
                baseAppeal: Math.min(97, company.product.baseAppeal + 8 + 5 * nextRandom(state)),
                ageMonths: 0
            };
            let writeOff = Math.floor(company.inventory / 2);
            if (company.isPlayer) {
                // Half of the old stock in every regional warehouse.
                writeOff = 0;
                for (const m of Object.values(company.markets)) {
                    const gone = Math.floor(m.inventory / 2);
                    m.inventory -= gone;
                    writeOff += gone;
                }
            }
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
                spilloverShare(company, a.countryId!) * regionalAwareness(company, a.countryId!)
            );
            pos!.enteredMonth = state.month;
            pos!.price = marketPrice(company, COUNTRY_BY_ID[a.countryId!]);
            // A new region comes with its three starting teams.
            if (company.isPlayer) openTeams(company);
            text = `Now selling in ${where}. Reach and awareness will build from here.`;
            break;
        case 'capacity':
            if (company.isPlayer && pos) {
                const added = capacityAdditionFor(a.cost, company, a.countryId!);
                pos.capacity += added;
                company.capacity += added;
                text = `The ${where} factory can now make ${pos.capacity.toLocaleString('en-US')} units a month.`;
            } else {
                company.capacity += capacityAdditionFor(a.cost, company, company.homeId);
                text = `Capacity is now ${company.capacity.toLocaleString('en-US')} units a month.`;
            }
            break;
        case 'supply':
            company.supplyResilience += 1;
            break;
        case 'cost_engineering':
            // The player's saving is regional and applied when units sell; a rival's is company-wide.
            if (!company.isPlayer) company.unitCost = Math.round(company.unitCost * (1 - T.costEngineering));
            break;
    }

    if (!company.isPlayer && a.defId !== 'entry' && a.defId !== 'nextgen') return;
    const label =
        def.levels && a.defId !== 'nextgen'
            ? `${def.name} level ${level}${where && a.defId !== 'entry' ? ` in ${where}` : ''}: ${def.levels[level - 1].name}`
            : def.name;
    events.push({
        month: state.month,
        kind: !company.isPlayer ? 'rival' : 'good',
        title: !company.isPlayer ? `${company.name}: ${def.name}` : `${label} — done`,
        text: company.isPlayer ? text : where ? `${company.name} — ${where}.` : text,
        countryId: a.countryId
    });
}

/** Units of capacity a finished expansion adds: what was paid for at the price when it started. */
function capacityAdditionFor(cost: number, company: Company, regionId: string): number {
    const lean = hasCombo(company, 'lean', company.isPlayer ? regionId : undefined) ? 1 - T.leanDiscount : 1;
    return Math.round(cost / (CAPACITY_UNIT_COST * expansionFactor(company, regionId) * lean));
}

export function progressInitiatives(state: GameState, events: GameEvent[]): void {
    for (const company of state.companies) {
        if (company.bankrupt) continue;
        const remaining: ActiveInitiative[] = [];
        // Work out every crew first, so finishing one project does not speed up another this month.
        const crews = company.active.map((a) => crewOn(company, teamFor(company, a.defId, a.countryId), a.people));
        company.active.forEach((a, i) => (a.work -= crews[i]));
        for (const a of company.active) {
            if (a.work <= 1e-6) complete(state, company, a, events);
            else remaining.push(a);
        }
        company.active = remaining;
    }
}
