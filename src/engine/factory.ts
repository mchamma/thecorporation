import { COUNTRIES } from '../data/countries';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { hasCombo, lvlIn, costIndex } from './tracks';
import type { Company, GameState } from './types';

/**
 * The player's factories. Each region has its own: capacity is not bought as a number but follows
 * from plants, people and process:
 *
 *     capacity = lines × shifts × output per line
 *
 * Factories hold lines, shifts are staffed by workers on a monthly wage, and output per line rises
 * with Automation and with the skill of the region's Operations team. Rivals keep one pooled factory.
 */
const F = RULES.supply;

/** Phones one line makes in one shift a month, in this region. */
export function lineOutput(company: Company, regionId: string): number {
    const skill = company.skill[`operations@${regionId}`] ?? 0;
    const bonus =
        F.automationOutputPerLevel * lvlIn(company, 'automation', regionId) +
        (F.skillOutput[Math.min(skill, F.skillOutput.length - 1)] ?? 0);
    return Math.round(F.line.unitsPerShift * (1 + bonus));
}

/** What Automation and the team's skill add to a line's output: 0.2 means 20% more. */
export function productivity(company: Company, regionId: string): { automation: number; skill: number } {
    const skill = company.skill[`operations@${regionId}`] ?? 0;
    return {
        automation: F.automationOutputPerLevel * lvlIn(company, 'automation', regionId),
        skill: F.skillOutput[Math.min(skill, F.skillOutput.length - 1)] ?? 0
    };
}

export function regionCapacity(company: Company, regionId: string): number {
    const m = company.markets[regionId];
    return m.lines * m.shifts * lineOutput(company, regionId);
}

/** Most lines the region's factories can hold. */
export function lineSlots(company: Company, regionId: string): number {
    return company.markets[regionId].factories * F.factory.maxLines;
}

/** Factories under construction in the region. */
export function factoriesComing(company: Company, regionId: string): number {
    return company.active.filter((a) => a.defId === 'factory' && a.countryId === regionId).length;
}

/**
 * Lines that can still be ordered here. A factory under construction counts: its spare room can
 * be ordered ahead, and those lines open with it.
 */
export function lineRoom(company: Company, regionId: string): number {
    const m = company.markets[regionId];
    const building = factoriesComing(company, regionId);
    const ordered = company.active.filter((a) => a.defId === 'line' && a.countryId === regionId).length;
    return (
        lineSlots(company, regionId) +
        building * F.factory.maxLines -
        m.lines -
        ordered -
        building * F.factory.includedLines
    );
}

/** Workers one shift needs here; Automation trims it. */
export function workersPerShift(company: Company, regionId: string): number {
    const m = company.markets[regionId];
    const cut = 1 - F.automationWorkersPerLevel * lvlIn(company, 'automation', regionId);
    return Math.ceil(m.lines * F.shifts.workersPerLine * cut);
}
export function factoryWorkers(company: Company, regionId: string): number {
    return workersPerShift(company, regionId) * company.markets[regionId].shifts;
}
/** Monthly wages of the shifts running here: later shifts are paid more per worker. */
export function shiftWages(company: Company, regionId: string, shifts = company.markets[regionId].shifts): number {
    let perWorker = 0;
    for (let i = 0; i < shifts; i++)
        perWorker += F.shifts.wagePerWorker[Math.min(i, F.shifts.wagePerWorker.length - 1)];
    return Math.round(workersPerShift(company, regionId) * perWorker * costIndex(regionId));
}
export function allFactoryWorkers(company: Company): number {
    if (!company.isPlayer) return 0;
    return COUNTRIES.reduce((sum, c) => sum + factoryWorkers(company, c.id), 0);
}
export function allShiftWages(company: Company): number {
    if (!company.isPlayer) return 0;
    return COUNTRIES.reduce((sum, c) => sum + shiftWages(company, c.id), 0);
}

/** Fixed monthly upkeep of the plants and lines in a region, running or not. */
export function plantUpkeep(company: Company, regionId: string): number {
    const m = company.markets[regionId];
    return m.factories * F.factory.upkeepPerMonth + m.lines * F.line.upkeepPerMonth;
}

function lean(company: Company, regionId: string): number {
    return hasCombo(company, 'lean', regionId) ? 1 - RULES.tracks.leanDiscount : 1;
}
/** Each further factory in a region costs more than the last. */
export function factoryCost(company: Company, regionId: string): number {
    const have = company.markets[regionId].factories;
    return F.factory.cost * (1 + F.factory.costGrowthPerFactory * have) * lean(company, regionId);
}
export function lineCost(company: Company, regionId: string): number {
    return F.line.cost * lean(company, regionId);
}

/** Keep each region's capacity, and the company total, in step with its lines, shifts and productivity. */
export function syncCapacity(company: Company): void {
    if (!company.isPlayer) return;
    let total = 0;
    for (const c of COUNTRIES) {
        const m = company.markets[c.id];
        m.capacity = m.present ? regionCapacity(company, c.id) : 0;
        total += m.capacity;
    }
    company.capacity = total;
}

/** One-off cost of going to `shifts` shifts: recruiting on the way up, severance on the way down. */
export function shiftChangeCost(company: Company, regionId: string, shifts: number): number {
    const now = company.markets[regionId].shifts;
    const per = workersPerShift(company, regionId);
    if (shifts > now) return (shifts - now) * per * F.shifts.hireCostPerWorker;
    return (shiftWages(company, regionId, now) - shiftWages(company, regionId, shifts)) * F.shifts.severanceMonths;
}

export function shiftBlocker(company: Company, regionId: string, shifts: number): string | null {
    const m = company.markets[regionId];
    if (!m || !m.present) return 'Not operating in this region';
    if (!m.lines) return 'Build a factory here first';
    if (!Number.isInteger(shifts) || shifts < 1 || shifts > F.shifts.max) return `Shifts run from 1 to ${F.shifts.max}`;
    if (shifts === m.shifts) return 'Already running that many shifts';
    const cost = shiftChangeCost(company, regionId, shifts);
    if (shifts > m.shifts && cost > budgetLeft(company, 'operations'))
        return `Over budget: recruiting the shift costs $${Math.round(cost / 1000)}k`;
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

/** Add or drop shifts. Adding recruits workers from the Operations fund; dropping pays severance. */
export function setShifts(state: GameState, company: Company, regionId: string, shifts: number): string | null {
    const blocker = shiftBlocker(company, regionId, shifts);
    if (blocker) return blocker;
    const m = company.markets[regionId];
    const cost = shiftChangeCost(company, regionId, shifts);
    company.cash -= cost;
    company.monthSpend += cost;
    if (shifts > m.shifts) spendFrom(company, 'operations', cost);
    else state.board.sentiment = Math.max(0, state.board.sentiment - F.shifts.layoffBoardPenalty);
    m.shifts = shifts;
    syncCapacity(company);
    return null;
}
