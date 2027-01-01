import FIRMS from '../rules/firms.json';
import { COUNTRY_BY_ID } from '../data/countries';
import { factoriesComing, factoryCost, lineCost, lineRoom, lineSlots, syncCapacity } from './factory';
import { refreshedAge } from './product';
import { boost, emptySeats, ROLES, seatOf, vacancyBlocker } from './officers';
import {
    crewFor,
    coveredBy,
    crewWith,
    freePeople,
    openTeams,
    projectEta,
    soloLoad,
    teamLoad,
    trainingLeft,
    sizeScale,
    skillName,
    skillOf,
    skillSaving,
    teamFor,
    teamRegion,
    teamSize,
    teamKey,
    entryDraw
} from './staff';
import { DEPTS, INITIATIVE_BY_ID } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { isPrimed, marketPrice, regionalAwareness } from './market';
import { nextRandom } from './random';
import { getPlayer } from './scoring';
import {
    expansionFactor,
    hasCombo,
    entryCompliance,
    isRegionalTrack,
    entryComplianceNeed,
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

/** True when the next level of a track is one a new phone generation set back: cheaper and quicker to redo. */
export function isRefit(company: Company, defId: InitiativeEffect): boolean {
    return (company.refit[defId] ?? 0) > 0;
}

/** The tracks a new generation would set back right now, with the level each would fall to. */
export function modelSetbacks(company: Company): { def: InitiativeDef; from: number; to: number }[] {
    const N = RULES.newModel;
    return N.tracks
        .map((id) => {
            const from = company.completed[id] ?? 0;
            return { def: INITIATIVE_BY_ID[id], from, to: Math.max(0, from - N.levelsLost) };
        })
        .filter((x) => x.from > x.to);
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
    if (def.id === 'factory' || def.id === 'line') {
        const r = countryId ?? company.homeId;
        cost = def.id === 'factory' ? factoryCost(company, r) : lineCost(company, r);
    } else if (def.id === 'capacity') {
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
        if (isRefit(company, defId)) cost *= RULES.newModel.refitCost;
    } else {
        cost = def.baseCost * (1 + (def.repeatScale ?? 0) * timesCompleted(company, defId, countryId));
        if (def.scope === 'country' && countryId) cost *= 1 + COUNTRY_BY_ID[countryId].marketSize / RULES.localCostSize;
    }
    if (def.id === 'entry') {
        // Regional spillover: opening next door to a market you already sell in is cheaper.
        if (countryId && isPrimed(company, countryId)) cost *= 1 - RULES.spilloverDiscount;
        if (entryCompliance(company) >= 1) cost *= 1 - T.complianceEntryDiscount;
    }
    if (isCapex(defId)) cost *= 1 - boost(company, 'scaler');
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
    // The player's team finishes sooner when it is more skilled than the job asks. Construction is not its work.
    const quick = (skill: number) =>
        company.isPlayer && !isCapex(defId) ? 1 - skillSaving(company, teamFor(company, defId, countryId), skill) : 1;
    if (def.levels) {
        const next = def.levels[Math.min(timesCompleted(company, defId, countryId), def.levels.length - 1)];
        // Re-fitting a level to a new phone is a smaller job than building it the first time.
        const months = isRefit(company, defId)
            ? Math.max(1, Math.ceil(next.duration * RULES.newModel.refitTime))
            : next.duration;
        // Design work on the current phone carries into its successor.
        const carried =
            company.isPlayer && defId === 'nextgen' ? 1 - RULES.newModel.designSpeed * lvl(company, 'design') : 1;
        return { skill: next.skill, people: next.people, months: months * quick(next.skill) * carried };
    }
    const faster = def.id === 'entry' && entryCompliance(company) >= 3;
    const months = faster ? Math.max(1, def.duration - 1) : def.duration;
    return { skill: def.skill, people: def.people, months: months * quick(def.skill) };
}

/**
 * People the next step needs to finish in its planned time. For the player a track level (or the next
 * phone) is a bigger job the more the region sells; construction and market entry are not.
 */
export function projectCrew(company: Company, defId: InitiativeEffect, countryId?: string): number {
    const def = INITIATIVE_BY_ID[defId];
    const plan = actionPlan(company, defId, countryId);
    if (!company.isPlayer || !def.levels) return plan.people;
    return Math.ceil(plan.people * sizeScale(company, teamFor(company, defId, countryId)) - 1e-9);
}

/**
 * Months the next step would take this company if started now: the work (crew × months) divided by
 * the people the team could put on it alongside what it already runs. With nobody free its chief does
 * one person's worth alone; Infinity when there is no settled chief either.
 */
export function initiativeDuration(
    company: Company,
    defId: InitiativeEffect,
    countryId?: string,
    /** Fewer people than the full-speed crew, when the CEO wants it that way. */
    limit?: number
): number {
    const plan = actionPlan(company, defId, countryId);
    if (!company.isPlayer) return plan.months;
    // Construction is contracted out, and a market entry has its people lent to it: both run at full speed.
    if (isCapex(defId) || defId === 'entry') return plan.months;
    const team = teamFor(company, defId, countryId);
    const full = projectCrew(company, defId, countryId);
    const crew = crewWith(company, team, Math.max(1, Math.min(full, limit ?? full)));
    return crew > 0 ? Math.max(1, Math.ceil((plan.months * full) / crew - 1e-9)) : Infinity;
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
        if (def.id === 'entry' && entryCompliance(company) < entryComplianceNeed(company, countryId)) {
            const need = entryComplianceNeed(company, countryId);
            return `${need > 1 ? 'A region far from home' : 'A region next door'}: needs Compliance level ${need}${company.isPlayer ? ' in your home region' : ''}`;
        }
        if (def.id === 'entry' && scrutinyBand(company, 'regulators') >= 2)
            return 'Regulators have frozen new market entries (scrutiny 60+)';
    }
    const regional = company.isPlayer && isRegionalTrack(def);
    if (regional) {
        if (!countryId || !COUNTRY_BY_ID[countryId]) return 'Pick a region';
        if (!company.markets[countryId].present) return 'Enter this market first';
        if (def.id === 'emerging_ops' && isWealthy(COUNTRY_BY_ID[countryId])) return 'Only for emerging regions';
    }
    // The player builds factories and lines; only rivals still buy capacity as a lump.
    if (company.isPlayer && def.id === 'capacity') return 'Build factories and lines instead';
    if (def.id === 'factory' || def.id === 'line') {
        if (!company.isPlayer) return 'Not available';
        const m = company.markets[countryId!];
        const building = factoriesComing(company, countryId!);
        if (def.id === 'line' && !m.factories && !building) return 'Build a factory here first';
        if (def.id === 'line' && lineRoom(company, countryId!) <= 0)
            return building
                ? 'Every factory here is full, the one being built included'
                : 'Every factory here is full: build another';
    }
    const where = def.scope === 'country' || regional ? countryId : undefined;
    if (company.active.some((a) => a.defId === defId && a.countryId === where)) return 'Already in progress';
    const done = timesCompleted(company, defId, countryId);
    if (def.maxTimes !== undefined && done >= def.maxTimes) return def.levels ? 'Fully upgraded' : 'Completed';
    for (const req of def.requires ?? []) {
        if (timesCompleted(company, req, countryId) < 1) return `Requires ${INITIATIVE_BY_ID[req].name}`;
    }
    // The team must be skilled enough for the level, and can only split itself so many ways. Its size
    // decides how long the work takes, not whether it can start.
    if (company.isPlayer) {
        if (defId === 'nextgen' && lvl(company, 'design') < RULES.newModel.needsDesign)
            return `Needs Product design level ${RULES.newModel.needsDesign} first: a new phone starts from design work`;
        const team = teamFor(company, defId, where);
        const { skill } = actionPlan(company, defId, countryId);
        if (skillOf(company, team) < skill)
            return `Needs a ${skillName(skill)} team (this one is ${skillName(skillOf(company, team))})`;
        // A new market is a step for the whole company: it waits until every chief officer is in place.
        if (defId === 'entry') {
            const missing = emptySeats(company);
            if (missing.length)
                return `A new market needs the full leadership team: hire a ${missing.map((s) => ROLES[s].title).join(', ')}`;
            // One set of books before the company runs in a second region.
            if (lvl(company, 'audit') < 1) return 'Needs an ERP system first (Audit level 1, in Finance)';
            // Operations and Legal each lend people for as long as the market takes to open.
            const names = { growth: 'Marketing', operations: 'Operations', governance: 'Legal' };
            for (const dept of ['growth', 'operations', 'governance'] as const) {
                const key = teamKey(dept, company.homeId);
                const need = entryDraw(company, key);
                const free = freePeople(company, key);
                if (free < need) return `Needs ${need} free people on your home ${names[dept]} team (it has ${free})`;
            }
        }
        // Nothing new starts in a department without its chief.
        const vacant = vacancyBlocker(company, seatOf(def.dept, def.id));
        if (vacant) return vacant;
        // A project needs somebody to do it. Construction is contracted out, so it does not. With
        // nobody free on the team its chief does the work alone: slowly, and one project at a time.
        if (!isCapex(defId) && freePeople(company, team) <= 0) {
            const seat = coveredBy(company, team);
            if (seat) {
                if (soloLoad(company, seat) >= RULES.staff.officerProjects)
                    return `${SOLO_BUSY}: your ${ROLES[seat].title} is already running a project alone, training included. Hire into the team to start another`;
            } else if (teamSize(company, team) <= 0) {
                const region = COUNTRY_BY_ID[teamRegion(team)]?.name;
                const name = DEPTS.find((d) => d.id === def.dept)!.name;
                return `${NOBODY}: hire into ${region ? `${region} ` : ''}${name} first`;
            } else {
                // Upkeep comes first: with everyone keeping things running, a project would never move.
                return 'Nobody free on this team: everyone is keeping what is built running. Hire more first';
            }
        }
        // Training takes one of the team's places.
        if (!isCapex(defId) && teamLoad(company, team) >= RULES.staff.maxParallel)
            return `This team is already running ${RULES.staff.maxParallel} projects${trainingLeft(company, team) > 0 ? ', its training included' : ''}`;
    }
    const cost = initiativeCost(company, defId, countryId);
    // The player's departments can only commit what is in their fund. Capital expenditure is the
    // exception: plants are paid for from cash or a loan, not from an operating budget.
    if (company.isPlayer && !isCapex(defId) && cost > budgetLeft(company, seatOf(def.dept, def.id))) {
        const left = Math.round(budgetLeft(company, seatOf(def.dept, def.id)) / 1000);
        const name = DEPTS.find((d) => d.id === def.dept)!.name;
        return `Over budget: ${name} has $${left.toLocaleString('en-US')}k available`;
    }
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

/** How a blocker starts when the only thing missing is people on the team. */
export const NOBODY = 'Nobody on this team yet';
/** How a blocker starts when the chief covering for an empty team already has a project of their own. */
export const SOLO_BUSY = 'Nobody free to take this on';

/** Capital expenditure: factories and production lines. Financed from cash or debt, outside the department funds. */
export function isCapex(defId: InitiativeEffect): boolean {
    return defId === 'factory' || defId === 'line';
}

export function startInitiative(
    state: GameState,
    company: Company,
    defId: InitiativeEffect,
    countryId?: string,
    /** The most people to put on it, when fewer than the full-speed crew. */
    crew?: number
): string | null {
    const blocker = initiativeBlocker(company, defId, countryId);
    if (blocker) return blocker;
    const def = INITIATIVE_BY_ID[defId];
    const cost = initiativeCost(company, defId, countryId);
    const plan = actionPlan(company, defId, countryId);
    let months = plan.months;
    // A fast-shipping CTO turns every Product project into a smaller job.
    if (def.dept === 'product') months *= 1 - boost(company, 'shipper');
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
    if (!isCapex(defId)) spendFrom(company, seatOf(def.dept, def.id), cost);
    const people = projectCrew(company, defId, countryId);
    const work = months * people;
    company.active.push({
        uid: state.nextUid++,
        defId,
        countryId: def.scope === 'country' || (company.isPlayer && isRegionalTrack(def)) ? countryId : undefined,
        work,
        total: work,
        people,
        cost,
        ...(company.isPlayer && !isCapex(defId) && defId !== 'entry' && validCrew(crew, people) && crew! < people
            ? { crew }
            : {})
    });
    return null;
}

const validCrew = (crew: number | undefined, people: number) =>
    crew !== undefined && Number.isInteger(crew) && crew >= 1 && crew <= people;

/** Set how many people a running project may use: fewer than its crew leaves the rest free for other work. */
export function setCrew(company: Company, uid: number, crew: number): string | null {
    const a = company.active.find((x) => x.uid === uid);
    if (!a) return 'That action is no longer running';
    if (isCapex(a.defId)) return 'Construction is contracted out';
    if (a.defId === 'entry') return 'A market entry runs on people lent to it';
    if (!validCrew(crew, a.people)) return `A crew here is 1 to ${a.people} people`;
    if (crew < a.people) a.crew = crew;
    else delete a.crew;
    return null;
}

function complete(state: GameState, company: Company, a: ActiveInitiative, events: GameEvent[]): void {
    const def = INITIATIVE_BY_ID[a.defId];
    const k = key(def, company, a.countryId);
    company.completed[k] = (company.completed[k] ?? 0) + 1;
    if (isRefit(company, a.defId)) company.refit[a.defId] = company.refit[a.defId]! - 1;
    const level = company.completed[k];
    const pos = a.countryId ? company.markets[a.countryId] : undefined;
    const where = a.countryId ? COUNTRY_BY_ID[a.countryId].name : '';
    let text = def.levels ? def.levels[Math.min(level, def.levels.length) - 1].desc || def.desc : '';

    switch (a.defId) {
        case 'nextgen': {
            company.product = {
                generation: company.product.generation + 1,
                baseAppeal: Math.min(
                    97,
                    company.product.baseAppeal + 8 + 5 * nextRandom(state) + Math.round(boost(company, 'design') * 30)
                ),
                ageMonths: 0,
                // A launch pushed through by a consulting firm is less well tested.
                ...(a.firm ? { rushed: true } : {})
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
            // Hardware work was done for the old model: those tracks step back and can be re-fitted.
            const back = modelSetbacks(company);
            for (const b of back) {
                company.completed[b.def.id] = b.to;
                company.refit[b.def.id] = (company.refit[b.def.id] ?? 0) + (b.from - b.to);
            }
            text = `Generation ${company.product.generation} launched.`;
            if (back.length)
                text += ` ${back.map((b) => `${b.def.name} is back to level ${b.to}`).join(' and ')} until it is re-fitted to the new phone, at ${Math.round(RULES.newModel.refitCost * 100)}% of the usual cost.`;
            break;
        }
        case 'design': {
            // New hardware in the phone on sale: it is partly a newer phone.
            const before = company.product.ageMonths;
            company.product.ageMonths = refreshedAge(before);
            const back = Math.round(before - company.product.ageMonths);
            if (back > 0)
                text =
                    `${text} The refresh takes ${back} ${back === 1 ? 'month' : 'months'} off the phone's age.`.trim();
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
        case 'factory':
            pos!.factories += 1;
            pos!.lines += RULES.supply.factory.includedLines;
            pos!.shifts = Math.max(1, pos!.shifts);
            text = `${where} now has ${pos!.factories} ${pos!.factories === 1 ? 'factory' : 'factories'} and ${pos!.lines} lines.`;
            break;
        case 'line':
            pos!.lines += 1;
            text = `${where} now runs ${pos!.lines} production lines.`;
            break;
        case 'supply':
            company.supplyResilience += 1;
            break;
        case 'cost_engineering':
            // The player's saving is regional and applied when units sell; a rival's is company-wide.
            if (!company.isPlayer) company.unitCost = Math.round(company.unitCost * (1 - T.costEngineering));
            break;
    }

    syncCapacity(company);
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

/**
 * What a consulting firm offers on a running action: the months left now, the months left with the
 * firm, the work that remains for your own team, and the fee. Null when there is nothing to offer.
 */
export function firmOffer(
    company: Company,
    a: ActiveInitiative
): { from: number; to: number; work: number; fee: number; discount: number } | null {
    if (isCapex(a.defId) || a.firm) return null;
    const crew = crewFor(company, a);
    if (!(crew > 0)) return null;
    const from = projectEta(company, a);
    // Firms are for the long jobs: a short one is not worth their while.
    if (from <= RULES.firm.minMonths) return null;
    const to = Math.max(1, Math.ceil(from * RULES.firm.speed));
    if (to >= from) return null;
    const work = Math.min(a.work, to * crew);
    // Priced on the action, not on salaries: the share of the whole job the firm takes over.
    // A firm that pitched for the work takes its discount off.
    const discount = a.pitch?.discount ?? 0;
    const fee = Math.ceil((a.cost * RULES.firm.costShare * (1 - discount) * ((a.work - work) / a.total)) / 1000) * 1000;
    return { from, to, work, fee, discount };
}

export function firmBlocker(company: Company, a: ActiveInitiative): string | null {
    const def = INITIATIVE_BY_ID[a.defId];
    if (isCapex(a.defId)) return 'Construction cannot be rushed';
    if (a.firm) return `${firmName(company, a)} is already on this`;
    const busy = firmBusy(company, a);
    if (busy) return busy;
    const vacant = vacancyBlocker(company, seatOf(def.dept, def.id));
    if (vacant) return vacant;
    if (!(crewFor(company, a) > 0)) return 'Nobody is working on this: hire the team first';
    if (projectEta(company, a) <= RULES.firm.minMonths)
        return `A firm only takes on a project with more than ${RULES.firm.minMonths} months left`;
    const offer = firmOffer(company, a);
    if (!offer) return 'This finishes next month anyway';
    const fund = seatOf(def.dept, def.id);
    if (offer.fee > budgetLeft(company, fund))
        return `Over budget: the firm charges $${Math.round(offer.fee / 1000)}k and the fund has $${Math.round(budgetLeft(company, fund) / 1000)}k`;
    if (company.cash < offer.fee) return 'Not enough cash';
    return null;
}

/**
 * The consulting firm for one action: each region has its own firm for each department. A
 * company-wide action goes to the firm in the home region. Names are in src/rules/firms.json.
 */
export function firmName(company: Company, a: { defId: InitiativeEffect; countryId?: string }): string {
    const def = INITIATIVE_BY_ID[a.defId];
    const names = FIRMS as Record<string, Record<string, string>>;
    const region = a.countryId && names[a.countryId] ? a.countryId : company.homeId;
    return names[region]?.[seatOf(def.dept, def.id)] ?? 'a consulting firm';
}

/** One firm, as a key: its region and the department it works for. */
export function firmKey(company: Company, a: { defId: InitiativeEffect; countryId?: string }): string {
    const def = INITIATIVE_BY_ID[a.defId];
    const names = FIRMS as Record<string, Record<string, string>>;
    const region = a.countryId && names[a.countryId] ? a.countryId : company.homeId;
    return `${region}:${seatOf(def.dept, def.id)}`;
}

/**
 * Why the firm for this action cannot take it right now, or null if it is free. A firm works on one
 * action at a time, and is unavailable for a while after a job finishes.
 */
export function firmBusy(company: Company, a: ActiveInitiative): string | null {
    const key = firmKey(company, a);
    const other = company.active.find((x) => x.firm && x.uid !== a.uid && firmKey(company, x) === key);
    if (other) return `${firmName(company, a)} is busy on ${INITIATIVE_BY_ID[other.defId].name}`;
    const rest = company.firmRest?.[key] ?? 0;
    if (rest > 0) return `${firmName(company, a)} is between jobs: back in ${rest} mo`;
    return null;
}

/**
 * Monthly, for the player: firms between jobs come closer to being free, pitches run down, and now
 * and then a free firm pitches a discount on one action it could speed up.
 */
function updateFirms(state: GameState, company: Company, events: GameEvent[]): void {
    for (const key of Object.keys(company.firmRest ?? {})) {
        company.firmRest![key] -= 1;
        if (company.firmRest![key] <= 0) delete company.firmRest![key];
    }
    for (const a of company.active) {
        if (!a.pitch) continue;
        a.pitch.left -= 1;
        if (a.pitch.left <= 0 || a.firm) delete a.pitch;
    }
    const open = company.active.filter((a) => !a.pitch && !firmBusy(company, a) && firmOffer(company, a));
    if (!open.length || nextRandom(state) >= RULES.firm.pitchChance) return;
    const a = open[Math.floor(nextRandom(state) * open.length)];
    a.pitch = { discount: RULES.firm.pitchDiscount, left: RULES.firm.pitchMonths };
    const where = a.countryId ? ` in ${COUNTRY_BY_ID[a.countryId].name}` : '';
    events.push({
        month: state.month,
        kind: 'info',
        title: `${firmName(company, a)} has time to spare`,
        text: `They are offering ${Math.round(RULES.firm.pitchDiscount * 100)}% off their fee to speed up ${INITIATIVE_BY_ID[a.defId].name}${where}, for the next ${RULES.firm.pitchMonths} months.`,
        countryId: a.countryId
    });
}

/**
 * What stopping a running action gives back: its price for the share of the work not yet done, to
 * the thousand. The rest is spent and lost, as is any consulting firm's fee.
 */
export function cancelRefund(a: ActiveInitiative): number {
    return a.total > 0 ? Math.floor((a.cost * Math.max(0, a.work)) / a.total / 1000) * 1000 : 0;
}

/** Stop a running action. The unspent share of its price goes back to the cash and to the fund it came from. */
export function cancelInitiative(company: Company, uid: number): string | null {
    const a = company.active.find((x) => x.uid === uid);
    if (!a) return 'That action is no longer running';
    const def = INITIATIVE_BY_ID[a.defId];
    const back = cancelRefund(a);
    company.cash += back;
    company.monthSpend -= back;
    if (!isCapex(a.defId)) spendFrom(company, seatOf(def.dept, def.id), -back);
    company.active = company.active.filter((x) => x.uid !== uid);
    return null;
}

/** Bring a consulting firm in on one running action: a one-off fee, and the time left is cut. */
export function hireFirm(company: Company, uid: number): string | null {
    const a = company.active.find((x) => x.uid === uid);
    if (!a) return 'That action is no longer running';
    const blocker = firmBlocker(company, a);
    if (blocker) return blocker;
    const offer = firmOffer(company, a)!;
    const def = INITIATIVE_BY_ID[a.defId];
    company.cash -= offer.fee;
    company.monthSpend += offer.fee;
    company.firmFees = (company.firmFees ?? 0) + offer.fee;
    spendFrom(company, seatOf(def.dept, def.id), offer.fee);
    a.work = offer.work;
    a.firm = true;
    delete a.pitch;
    return null;
}

/** Units of capacity a finished expansion adds: what was paid for at the price when it started. */
function capacityAdditionFor(cost: number, company: Company, regionId: string): number {
    const lean = hasCombo(company, 'lean', company.isPlayer ? regionId : undefined) ? 1 - T.leanDiscount : 1;
    return Math.round(cost / (CAPACITY_UNIT_COST * expansionFactor(company, regionId) * lean));
}

/** A finished line with no finished factory to go into yet. */
export function lineWaits(company: Company, a: ActiveInitiative): boolean {
    const r = a.countryId ?? company.homeId;
    return company.markets[r].lines >= lineSlots(company, r);
}

export function progressInitiatives(state: GameState, events: GameEvent[]): void {
    for (const company of state.companies) {
        if (company.bankrupt) continue;
        const remaining: ActiveInitiative[] = [];
        // Work out every crew first, so finishing one project does not speed up another this month.
        const crews = company.active.map((a) => crewFor(company, a));
        company.active.forEach((a, i) => (a.work -= crews[i]));
        for (const a of company.active) {
            if (a.work <= 1e-6 && a.defId === 'line' && lineWaits(company, a)) {
                // Ordered ahead for a factory still going up: it opens when the factory does.
                a.work = 0;
                remaining.push(a);
            } else if (a.work <= 1e-6) {
                // The firm that worked on it takes a break before its next job.
                if (a.firm && company.isPlayer)
                    (company.firmRest ??= {})[firmKey(company, a)] = RULES.firm.restMonths + 1;
                complete(state, company, a, events);
            } else remaining.push(a);
        }
        company.active = remaining;
        if (company.isPlayer) updateFirms(state, company, events);
    }
}
