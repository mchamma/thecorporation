import { COUNTRIES } from '../data/countries';
import { INITIATIVE_BY_ID, TRACKS } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import { budgetLeft, spendFrom } from './budget';
import { isRegionalTrack, lvlIn } from './tracks';
import type { ActiveInitiative, Company, Dept, GameEvent, GameState, InitiativeEffect, TrackId } from './types';

const S = RULES.staff;
export const HQ = 'hq';
export const REGIONAL_DEPTS: Dept[] = ['growth', 'operations', 'governance'];

/**
 * Teams. Product and the factory side of Operations each have one company-wide team ("hq").
 * Growth, Operations and Governance also have a team in every region the company sells in.
 */
export function teamKey(dept: Dept, regionId: string = HQ): string {
    return `${dept}@${regionId}`;
}
export function teamDept(key: string): Dept {
    return key.split('@')[0] as Dept;
}
export function teamRegion(key: string): string {
    return key.split('@')[1];
}

/**
 * The team that runs an action: the regional team for a regional track, the home region's team for a
 * market entry (the new region has no people yet), otherwise the company-wide one.
 */
export function teamFor(company: Company, defId: InitiativeEffect, regionId?: string): string {
    const def = INITIATIVE_BY_ID[defId];
    if (def.id === 'entry') return teamKey(def.dept, company.homeId);
    return teamKey(def.dept, isRegionalTrack(def) && regionId ? regionId : HQ);
}

export function teamSize(company: Company, key: string): number {
    return company.staff[key] ?? 0;
}

/** The teams a company should have: the two company-wide ones plus three in each region. */
export function teamKeys(company: Company): string[] {
    const keys = [teamKey('product')];
    for (const c of COUNTRIES) {
        if (company.markets[c.id].present) for (const d of REGIONAL_DEPTS) keys.push(teamKey(d, c.id));
    }
    return keys;
}

/** Day one, and every time a region is entered: each team there starts at the size level 1 needs. */
export function openTeams(company: Company): void {
    for (const key of teamKeys(company)) if (company.staff[key] === undefined) company.staff[key] = S.start;
}

/** The projects a team is working on right now. */
export function teamProjects(company: Company, key: string): ActiveInitiative[] {
    return company.active.filter((a) => teamFor(company, a.defId, a.countryId) === key);
}

/**
 * People working on one project this month. A team splits its people equally between its running
 * projects; a project cannot use more than its planned crew times the speed limit. `sharing` is how
 * many projects the team is split between (defaults to what it runs now). Rivals always field the
 * planned crew.
 */
export function crewOn(company: Company, key: string, people: number, sharing?: number): number {
    if (!company.isPlayer) return people;
    const n = Math.max(1, sharing ?? teamProjects(company, key).length);
    return Math.min(people * S.maxSpeed, teamSize(company, key) / n);
}

/** Months until a running project finishes at the team's current size and workload. */
export function projectEta(company: Company, a: ActiveInitiative): number {
    const crew = crewOn(company, teamFor(company, a.defId, a.countryId), a.people);
    return crew > 0 ? Math.max(1, Math.ceil(a.work / crew - 1e-9)) : Infinity;
}

/** The levels a team holds among its tracks. */
function heldLevels(company: Company, key: string) {
    const dept = teamDept(key);
    const region = teamRegion(key);
    const out = [];
    for (const t of TRACKS) {
        if (t.dept !== dept || !t.levels) continue;
        if (isRegionalTrack(t) !== (region !== HQ)) continue;
        const held = region === HQ ? (company.completed[t.id] ?? 0) : lvlIn(company, t.id as TrackId, region);
        if (held > 0) out.push(t.levels[Math.min(held, t.levels.length) - 1]);
    }
    return out;
}

/** The biggest crew a team needs for the levels it holds and the projects it is running. */
export function teamFloor(company: Company, key: string): number {
    let need = 0;
    for (const level of heldLevels(company, key)) need = Math.max(need, level.people);
    for (const a of teamProjects(company, key)) need = Math.max(need, a.people);
    return need;
}

// --- Skill ---

export const SKILLS = S.skills;
export const TOP_SKILL = SKILLS.length - 1;

/** A team's skill: 0 Entry Level, rising one step with each completed training. */
export function skillOf(company: Company, key: string): number {
    return Math.min(TOP_SKILL, company.skill[key] ?? 0);
}
export function skillName(skill: number): string {
    return SKILLS[Math.min(TOP_SKILL, Math.max(0, skill))].name;
}
export function salaryOf(company: Company, key: string): number {
    return SKILLS[skillOf(company, key)].salaryPerMonth;
}
export function teamPayroll(company: Company, key: string): number {
    return teamSize(company, key) * salaryOf(company, key);
}
/** Months left on a team's training, 0 when none is running. */
export function trainingLeft(company: Company, key: string): number {
    return company.training[key] ?? 0;
}
/** One-off cost of training the whole team up one step. */
export function trainCost(company: Company, key: string): number {
    const next = SKILLS[Math.min(TOP_SKILL, skillOf(company, key) + 1)];
    return teamSize(company, key) * next.trainingCostPerPerson;
}

export function trainBlocker(company: Company, key: string): string | null {
    if (!teamExists(company, key)) return 'No such team';
    if (skillOf(company, key) >= TOP_SKILL) return `Already ${skillName(TOP_SKILL)}`;
    if (trainingLeft(company, key) > 0) return 'Training already under way';
    if (teamSize(company, key) <= 0) return 'Nobody to train';
    const cost = trainCost(company, key);
    if (cost > budgetLeft(company, teamDept(key))) return `Over budget: training costs $${cost / 1000}k`;
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

/** Send a team on training, paid from its department's fund. The skill arrives when it ends. */
export function train(company: Company, key: string): string | null {
    const blocker = trainBlocker(company, key);
    if (blocker) return blocker;
    const cost = trainCost(company, key);
    company.cash -= cost;
    company.monthSpend += cost;
    spendFrom(company, teamDept(key), cost);
    company.training[key] = Math.max(1, SKILLS[skillOf(company, key) + 1].trainingMonths);
    return null;
}

export function progressTraining(state: GameState, events: GameEvent[]): void {
    for (const company of state.companies) {
        for (const key of Object.keys(company.training)) {
            company.training[key] -= 1;
            if (company.training[key] > 0) continue;
            delete company.training[key];
            company.skill[key] = skillOf(company, key) + 1;
            if (!company.isPlayer) continue;
            const region = teamRegion(key);
            const where = region === HQ ? 'company-wide' : COUNTRIES.find((c) => c.id === region)!.name;
            events.push({
                month: state.month,
                kind: 'good',
                title: `Training complete: ${skillName(company.skill[key])}`,
                text: `The ${where} ${teamDept(key)} team is now ${skillName(company.skill[key])}, at $${salaryOf(company, key).toLocaleString('en-US')} a month per person.`,
                countryId: region === HQ ? undefined : region
            });
        }
    }
}

/** Monthly salaries of one department, across all its teams. */
export function payroll(company: Company, dept: Dept): number {
    let total = 0;
    for (const key in company.staff) if (teamDept(key) === dept) total += teamPayroll(company, key);
    return total;
}
export function staffIn(company: Company, dept: Dept): number {
    let people = 0;
    for (const key in company.staff) if (teamDept(key) === dept) people += company.staff[key];
    return people;
}
export function headcount(company: Company): number {
    let people = 0;
    for (const key in company.staff) people += company.staff[key];
    return people;
}
export function totalPayroll(company: Company): number {
    let total = 0;
    for (const key in company.staff) total += teamPayroll(company, key);
    return total;
}

/** Recruiting one step of people. New hires arrive at the team's skill, so their training is paid for too. */
export function hireCost(company: Company, key: string): number {
    const upTo = Math.min(TOP_SKILL, skillOf(company, key) + (trainingLeft(company, key) > 0 ? 1 : 0));
    let perPerson = S.hireCost;
    for (let i = 1; i <= upTo; i++) perPerson += SKILLS[i].trainingCostPerPerson;
    return S.step * perPerson;
}
export function severance(company: Company, key: string): number {
    return S.step * salaryOf(company, key) * S.severanceMonths;
}

function teamExists(company: Company, key: string): boolean {
    return teamKeys(company).includes(key);
}

export function hireBlocker(company: Company, key: string): string | null {
    if (!teamExists(company, key)) return 'No such team';
    const cost = hireCost(company, key);
    if (teamSize(company, key) + S.step > S.maxTeam) return `A team tops out at ${S.maxTeam} people`;
    if (cost > budgetLeft(company, teamDept(key))) return `Over budget: recruiting costs $${cost / 1000}k`;
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

/** Recruit one step of people into a team, paid from its department's fund. */
export function hire(company: Company, key: string): string | null {
    const blocker = hireBlocker(company, key);
    if (blocker) return blocker;
    const cost = hireCost(company, key);
    company.cash -= cost;
    company.monthSpend += cost;
    spendFrom(company, teamDept(key), cost);
    company.staff[key] = teamSize(company, key) + S.step;
    return null;
}

export function layOffBlocker(company: Company, key: string): string | null {
    if (!teamExists(company, key)) return 'No such team';
    if (teamSize(company, key) <= 0) return 'Nobody left to lay off';
    const floor = teamFloor(company, key);
    if (teamSize(company, key) - S.step < floor) return `This team's levels and projects need ${floor} people`;
    return null;
}

/** Let one step of people go: severance is paid in cash and the board takes note. */
export function layOff(state: GameState, company: Company, key: string): string | null {
    const blocker = layOffBlocker(company, key);
    if (blocker) return blocker;
    const cost = severance(company, key);
    company.cash -= cost;
    company.monthSpend += cost;
    company.staff[key] = teamSize(company, key) - S.step;
    if (company.isPlayer) state.board.sentiment = Math.max(0, state.board.sentiment - S.layoffBoard);
    return null;
}

/** Rivals do not manage hiring: each of their teams simply matches the levels the company runs. */
export function syncRivalStaff(company: Company): void {
    const next: Record<string, number> = {};
    for (const key of teamKeys(company)) {
        next[key] = Math.max(S.start, teamFloor(company, key));
        // ...and is as skilled as its highest level needs.
        company.skill[key] = Math.max(0, ...heldLevels(company, key).map((l) => l.skill));
    }
    company.staff = next;
}
