import { COUNTRIES } from '../data/countries';
import { INITIATIVE_BY_ID, TRACKS } from '../data/initiatives';
import { RULES } from '../industries/consumer-electronics';
import STAFF from '../rules/staff.json';
import { budgetLeft, spendFrom } from './budget';
import { allFactoryWorkers, allShiftWages } from './factory';
import { noteLayoff, officerOf, officerSalary, ROLES, seatOf, vacancyBlocker } from './officers';
import { costIndex, isRegionalTrack } from './tracks';
import type {
    ActiveInitiative,
    Company,
    Dept,
    GameEvent,
    GameState,
    InitiativeDef,
    InitiativeEffect,
    Seat
} from './types';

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
/** Finance has a team of its own at home, apart from Legal's, though both sit under Governance. */
const FINANCE = 'finance';
export function financeTeam(company: Company): string {
    return `${FINANCE}@${company.homeId}`;
}
export function isFinanceTeam(key: string): boolean {
    return key.startsWith(`${FINANCE}@`);
}
export function teamDept(key: string): Dept {
    return isFinanceTeam(key) ? 'governance' : (key.split('@')[0] as Dept);
}
/** The chief a team reports to, whose fund pays for it. */
export function teamSeat(key: string): Seat {
    return isFinanceTeam(key) ? 'governance' : seatOf(teamDept(key));
}
export function teamRegion(key: string): string {
    return key.split('@')[1];
}

/**
 * The team that runs an action: the regional team for a regional track, the home region's team for a
 * market entry (the new region has no people yet) and for Legal and Audit, otherwise Product's.
 */
export function teamFor(company: Company, defId: InitiativeEffect, regionId?: string): string {
    const def = INITIATIVE_BY_ID[defId];
    if (def.id === 'entry') return teamKey(def.dept, company.homeId);
    // The player's Finance team builds and keeps what the CFO runs: Audit.
    if (company.isPlayer && seatOf(def.dept, def.id) === 'governance') return financeTeam(company);
    if (isRegionalTrack(def) && regionId) return teamKey(def.dept, regionId);
    // Company-wide work: Product has its own team; Legal and Audit are run by Governance at home.
    return teamKey(def.dept, def.dept === 'product' ? HQ : company.homeId);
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
    if (company.isPlayer) keys.push(financeTeam(company));
    return keys;
}

/**
 * A game saved before Finance had its own team: the people who were keeping Audit running move over
 * from the home Legal team, with its skill, so nothing is lost and nobody new is paid.
 */
export function openFinanceTeam(company: Company): void {
    const key = financeTeam(company);
    if (!company.isPlayer || company.staff[key] !== undefined) return;
    const legal = teamKey('governance', company.homeId);
    company.staff[key] = 0;
    const moved = Math.min(teamSize(company, legal), supportNeed(company, key));
    company.staff[key] = moved;
    company.staff[legal] = teamSize(company, legal) - moved;
    if (company.skill[legal] !== undefined) company.skill[key] = company.skill[legal];
}

/** Day one, and every time a region is entered: each team there starts at the size level 1 needs. */
export function openTeams(company: Company): void {
    for (const key of teamKeys(company)) if (company.staff[key] === undefined) company.staff[key] = S.start;
}

// --- Size: projects and the people needed to keep levels running both grow with sales ---

const P = S.projects;
/** Factories and lines are built by contractors: their schedule does not depend on the team. */
const CAPEX = new Set<string>(['factory', 'line']);

/** Last month's sales behind a team: its region's revenue, or the whole company's for the company-wide team. */
export function teamSales(company: Company, key: string): number {
    const region = teamRegion(key);
    if (region === HQ) return company.last.revenue;
    return company.markets[region]?.revenue ?? 0;
}

/**
 * The sales a team's workload is judged on: last month's, smoothed over recent months so that a jump
 * in sales raises the work gradually and leaves time to hire.
 */
export function smoothedSales(company: Company, key: string): number {
    return company.salesAvg?.[teamRegion(key)] ?? teamSales(company, key);
}

/** Month close: move each smoothed figure part of the way toward last month's sales. */
export function updateSalesAvg(company: Company): void {
    const avg = (company.salesAvg ??= {});
    const step = (id: string, now: number) => {
        avg[id] = avg[id] === undefined ? now : avg[id] + (now - avg[id]) / P.salesSmoothingMonths;
    };
    step(HQ, company.last.revenue);
    for (const c of COUNTRIES) if (company.markets[c.id].present) step(c.id, company.markets[c.id].revenue);
}

/** How much bigger the team's work is than in a small market: 1 up to the reference sales, then in proportion. */
export function sizeScale(company: Company, key: string, sales = smoothedSales(company, key)): number {
    return Math.max(1, sales / P.salesPerScale[teamDept(key)]);
}

/** The levels a team holds, track by track. A phone generation is not a level to maintain. */
export function teamLevels(
    company: Company,
    key: string
): { def: InitiativeDef; held: number; completedKey: string }[] {
    const dept = teamDept(key);
    const region = teamRegion(key);
    const out = [];
    for (const t of TRACKS) {
        if (t.dept !== dept || !t.levels || t.id === 'nextgen') continue;
        // Under Governance, the Finance team holds the CFO's tracks and the Legal team the rest.
        if (company.isPlayer && dept === 'governance' && (seatOf(t.dept, t.id) === 'governance') !== isFinanceTeam(key))
            continue;
        const regional = company.isPlayer && isRegionalTrack(t);
        // A company-wide track is looked after by one team: Product's own, or the home region's.
        if (!regional && company.isPlayer && region !== (dept === 'product' ? HQ : company.homeId)) continue;
        if (!company.isPlayer && isRegionalTrack(t) !== (region !== HQ)) continue;
        const completedKey = regional ? `${t.id}@${region}` : t.id;
        const held = Math.min(company.completed[completedKey] ?? 0, t.levels.length);
        if (held > 0) out.push({ def: t, held, completedKey });
    }
    return out;
}

export function levelCount(company: Company, key: string): number {
    return teamLevels(company, key).reduce((sum, l) => sum + l.held, 0);
}

/** People the team needs to keep what it has built running: a few per level, more as sales grow. */
export function supportNeed(company: Company, key: string, extraLevels = 0): number {
    return Math.ceil((levelCount(company, key) + extraLevels) * P.supportPerLevel * sizeScale(company, key) - 1e-9);
}

/** Where the number is heading: the people the team would need if last month's sales held. */
export function supportNeedAhead(company: Company, key: string, extraLevels = 0): number {
    return Math.ceil(
        (levelCount(company, key) + extraLevels) *
            P.supportPerLevel *
            sizeScale(company, key, teamSales(company, key)) -
            1e-9
    );
}

/** Levels this team is building right now: each will need people to keep it running once it is finished. */
export function levelsUnderWay(company: Company, key: string): number {
    return teamProjects(company, key).filter((a) => INITIATIVE_BY_ID[a.defId].levels && a.defId !== 'nextgen').length;
}

/** People the team will need once everything it is building is finished. */
export function supportNeedSoon(company: Company, key: string): number {
    return supportNeed(company, key, levelsUnderWay(company, key));
}

/**
 * Consultants standing in for the people a team is short of. Nothing a team has built is lost when it
 * is too small: the gap is filled, at a steep price, until the team is hired back up. They keep what
 * is built running and do no project work.
 */
export function consultants(company: Company, key: string): number {
    if (!company.isPlayer) return 0;
    return Math.max(0, supportNeed(company, key) - teamSize(company, key));
}

/** What one team's consultants cost a month: a multiple of the salary of the people they replace. */
export function consultantCost(company: Company, key: string): number {
    return Math.round(consultants(company, key) * salaryOf(company, key) * P.consultantMultiple);
}

/** The month's consultant bill, for one fund or for the whole company. */
export function consultantBill(company: Company, fund?: Seat): number {
    if (!company.isPlayer) return 0;
    let total = 0;
    for (const key of teamKeys(company)) if (!fund || teamSeat(key) === fund) total += consultantCost(company, key);
    return total;
}

/** Month close for the player: note when consultants are brought in for a team, and when they leave. */
export function updateSupport(state: GameState, company: Company, events: GameEvent[]): void {
    const DEPT_NAMES = {
        growth: 'Marketing',
        product: 'Engineering',
        operations: 'Operations',
        governance: 'Legal'
    };
    for (const key of teamKeys(company)) {
        const hired = consultants(company, key);
        if (!hired) {
            delete company.shortMonths[key];
            continue;
        }
        const months = (company.shortMonths[key] ?? 0) + 1;
        company.shortMonths[key] = months;
        if (months > 1) continue;
        const region = teamRegion(key);
        const regionName = COUNTRIES.find((c) => c.id === region)?.name;
        const team = `${regionName ?? 'Company-wide'} ${isFinanceTeam(key) ? 'Finance' : DEPT_NAMES[teamDept(key)]}`;
        const need = supportNeed(company, key);
        const have = teamSize(company, key);
        // An internal memo from whoever runs the department, with a way straight to the team.
        const seat = teamSeat(key);
        const chief = officerOf(company, seat);
        events.push({
            month: state.month,
            kind: 'info',
            cat: 'memo',
            title: `Consultants brought in: ${team}`,
            text: `The team needs ${need} people to keep its ${levelCount(company, key)} levels running and has ${have}. ${hired} ${hired === 1 ? 'consultant covers' : 'consultants cover'} the gap at ${P.consultantMultiple} times a salary, $${consultantCost(company, key).toLocaleString('en-US')} a month from the department's fund, until you hire. The number needed rises with sales${regionName ? ' in the region' : ''}. I recommend hiring ${hired === 1 ? 'the one person' : `the ${hired} people`} we are short of.`,
            countryId: regionName ? region : undefined,
            from: chief ? `${chief.name}, ${ROLES[seat].name}` : 'Human resources',
            go: {
                panel: isFinanceTeam(key) ? 'finance' : teamDept(key),
                region: regionName ? region : company.homeId,
                tile: 'team',
                label: 'Open the team'
            }
        });
    }
}

/** The player's market entry has its people lent to it for the whole job, so it always has its full crew. */
const lent = (company: Company, a: { defId: string }) => company.isPlayer && a.defId === 'entry';

/** The projects a team is working on right now. Construction is not the team's work, and a market entry has its own people on loan. */
export function teamProjects(company: Company, key: string): ActiveInitiative[] {
    return company.active.filter(
        (a) => !CAPEX.has(a.defId) && !lent(company, a) && teamFor(company, a.defId, a.countryId) === key
    );
}

/** People one home team lends to each market entry while it runs: Marketing, Operations and Legal. */
export function entryDraw(company: Company, key: string): number {
    if (!company.isPlayer || teamRegion(key) !== company.homeId || isFinanceTeam(key)) return 0;
    // Marketing lends the crew that sets up the sales offices; the others lend a fixed few.
    if (teamDept(key) === 'growth') return INITIATIVE_BY_ID.entry.people;
    return S.entryDraw[teamDept(key)] ?? 0;
}

/** People a team has out on loan right now, to the markets being opened. They come back when each one opens. */
export function onLoan(company: Company, key: string): number {
    const each = entryDraw(company, key);
    return each ? each * company.active.filter((a) => a.defId === 'entry').length : 0;
}

/**
 * People who can build: the ones not needed to keep what the team has built running, and not lent
 * to a market that is opening. Upkeep comes first, so a team that is all upkeep builds nothing until
 * it hires.
 */
export function freePeople(company: Company, key: string): number {
    return Math.max(0, teamSize(company, key) - supportNeed(company, key) - onLoan(company, key));
}

/**
 * The most people a project may use: its full-speed crew, or fewer when the CEO has dialled it down.
 */
export function crewCap(a: ActiveInitiative): number {
    return Math.max(1, Math.min(a.people, a.crew ?? a.people));
}

/** Hands shared out equally, nobody getting more than their cap: what one cannot use goes to the others. */
function shareOut(hands: number, caps: number[]): number[] {
    const out = caps.map(() => 0);
    const order = caps.map((_, i) => i).sort((a, b) => caps[a] - caps[b]);
    let left = Math.max(0, hands);
    order.forEach((i, k) => {
        out[i] = Math.min(caps[i], left / (order.length - k));
        left -= out[i];
    });
    return out;
}

/**
 * People on each of a team's running projects this month, in the order they run, followed by what
 * projects of the `extra` crews would get if they were started too. The team's free people are
 * shared equally, no project taking more than its crew, and what one cannot use goes to the rest.
 * With nobody free, a settled chief puts in one person's worth. Rivals always field the full crew.
 */
export function crewShares(company: Company, key: string, extra: number[] = []): number[] {
    const caps = [...teamProjects(company, key).map(crewCap), ...extra];
    if (!company.isPlayer) return caps;
    const free = freePeople(company, key);
    return shareOut(free > 0 ? free : coveredBy(company, key) ? S.officerCrew : 0, caps);
}

/** People a project of this crew would get if the team started it now, alongside what it runs. */
export function crewWith(company: Company, key: string, crew: number): number {
    return crewShares(company, key, [crew])[teamProjects(company, key).length];
}

/**
 * The chief who does the work when a team has nobody free: settled in the seat, they put in one
 * person's worth themselves, so a project runs, only slowly. Null when the team has free people, the
 * seat is empty or its officer is still settling in.
 */
export function coveredBy(company: Company, key: string): Seat | null {
    if (!company.isPlayer || freePeople(company, key) > 0) return null;
    const seat = teamSeat(key);
    const o = officerOf(company, seat);
    return o && o.onboarding <= 0 ? seat : null;
}

/** The projects a chief is running alone, across all of their teams. */
export function soloProjects(company: Company, seat: Seat): ActiveInitiative[] {
    return company.active.filter(
        (a) =>
            !CAPEX.has(a.defId) &&
            !lent(company, a) &&
            coveredBy(company, teamFor(company, a.defId, a.countryId)) === seat
    );
}

/** Months until a running project finishes at the team's current size. */
export function projectEta(company: Company, a: ActiveInitiative): number {
    const crew = crewFor(company, a);
    return crew > 0 ? Math.max(1, Math.ceil(a.work / crew - 1e-9)) : Infinity;
}

/** People a project gets this month. */
export function crewFor(company: Company, a: ActiveInitiative): number {
    if (CAPEX.has(a.defId) || lent(company, a)) return a.people;
    const key = teamFor(company, a.defId, a.countryId);
    const at = teamProjects(company, key).findIndex((x) => x.uid === a.uid);
    return at < 0 ? crewWith(company, key, crewCap(a)) : crewShares(company, key)[at];
}

/** The levels a team holds among its tracks. */
function heldLevels(company: Company, key: string) {
    return teamLevels(company, key).map((l) => l.def.levels![l.held - 1]);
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
/** Share of a job's planned time a team saves by being more skilled than the job asks. */
export function skillSaving(company: Company, key: string, needed: number): number {
    return Math.max(0, skillOf(company, key) - needed) * S.skillSpeed;
}
/** A team's training programmes, one per skill step: the course, what it covers, and what its graduates are called. */
export function programmeFor(key: string, toSkill: number): { course: string; about: string; title: string } {
    const list = STAFF.programmes[isFinanceTeam(key) ? 'finance' : teamDept(key)];
    return list[Math.min(list.length, Math.max(1, toSkill)) - 1];
}
/** What a team at this skill is called: its own title once trained, with the skill it stands for. */
export function teamTitle(key: string, skill: number): string {
    return skill <= 0 ? skillName(0) : `${programmeFor(key, skill).title} · ${skillName(skill)}`;
}
export function skillName(skill: number): string {
    return SKILLS[Math.min(TOP_SKILL, Math.max(0, skill))].name;
}
export function salaryOf(company: Company, key: string): number {
    // Salaries follow local wages; the company-wide team is paid at the home region's level.
    const region = teamRegion(key) === HQ ? company.homeId : teamRegion(key);
    return Math.round(SKILLS[skillOf(company, key)].salaryPerMonth * costIndex(region));
}
export function teamPayroll(company: Company, key: string): number {
    return teamSize(company, key) * salaryOf(company, key);
}
/** What a team has on its plate: its running projects, and its training, which takes a project's place. */
export function teamLoad(company: Company, key: string): number {
    return teamProjects(company, key).length + (trainingLeft(company, key) > 0 ? 1 : 0);
}

/** What a chief is carrying alone: the projects and training of their teams that have nobody free. */
export function soloLoad(company: Company, seat: Seat): number {
    const training = Object.keys(company.training).filter(
        (key) => trainingLeft(company, key) > 0 && coveredBy(company, key) === seat
    ).length;
    return soloProjects(company, seat).length + training;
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
    const vacant = vacancyBlocker(company, teamSeat(key));
    if (vacant) return vacant;
    if (skillOf(company, key) >= TOP_SKILL) return `Already ${skillName(TOP_SKILL)}`;
    if (trainingLeft(company, key) > 0) return 'Training already under way';
    if (teamSize(company, key) <= 0) return 'Nobody to train';
    // Training takes a project's place: a team with a full slate waits, and so does one whose chief is
    // already carrying a project alone.
    if (teamLoad(company, key) >= S.maxParallel)
        return `This team is already running ${S.maxParallel} projects: training takes the place of one`;
    const solo = coveredBy(company, key);
    if (solo && soloLoad(company, solo) >= S.officerProjects)
        return `Your ${ROLES[solo].title} is already running a project alone: training counts as another`;
    const cost = trainCost(company, key);
    if (cost > budgetLeft(company, teamSeat(key))) return `Over budget: training costs $${cost / 1000}k`;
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
    spendFrom(company, teamSeat(key), cost);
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
                title: `Training complete: ${programmeFor(key, company.skill[key]).course}`,
                text: `The ${where} ${isFinanceTeam(key) ? 'Finance' : teamDept(key)} team are now ${teamTitle(key, company.skill[key])}, at $${salaryOf(company, key).toLocaleString('en-US')} a month per person.`,
                countryId: region === HQ ? undefined : region
            });
        }
    }
}

/** Monthly salaries paid from one fund: its teams and its chief officer. The Finance fund pays only the CFO. */
export function payroll(company: Company, dept: Seat): number {
    let total = officerSalary(company, dept);
    for (const key in company.staff) if (teamSeat(key) === dept) total += teamPayroll(company, key);
    // Shift workers in the factories are paid from the Operations fund.
    return dept === 'operations' ? total + allShiftWages(company) : total;
}
export function staffIn(company: Company, dept: Seat): number {
    let people = 0;
    for (const key in company.staff) if (teamSeat(key) === dept) people += company.staff[key];
    return dept === 'operations' ? people + allFactoryWorkers(company) : people;
}
export function headcount(company: Company): number {
    let people = 0;
    for (const key in company.staff) people += company.staff[key];
    return people + allFactoryWorkers(company);
}
export function totalPayroll(company: Company): number {
    let total = 0;
    for (const key in company.staff) total += teamPayroll(company, key);
    for (const d of ['growth', 'product', 'operations', 'governance', 'legal'] as const)
        total += officerSalary(company, d);
    return total + allShiftWages(company);
}

/** Recruiting one step of people. New hires arrive at the team's skill, so their training is paid for too. */
export function hireCost(company: Company, key: string, steps = 1, people = steps * S.step): number {
    const upTo = Math.min(TOP_SKILL, skillOf(company, key) + (trainingLeft(company, key) > 0 ? 1 : 0));
    let perPerson = S.hireCost;
    for (let i = 1; i <= upTo; i++) perPerson += SKILLS[i].trainingCostPerPerson;
    return people * perPerson;
}
export function severance(company: Company, key: string, steps = 1, people = steps * S.step): number {
    return people * salaryOf(company, key) * S.severanceMonths;
}

function teamExists(company: Company, key: string): boolean {
    return teamKeys(company).includes(key);
}

const validSteps = (steps: number) => Number.isInteger(steps) && steps >= 1 && steps <= 1000;
const validPeople = (people: number) => Number.isInteger(people) && people >= 1 && people <= S.maxTeam;

export function hireBlocker(company: Company, key: string, steps = 1, people = steps * S.step): string | null {
    if (!teamExists(company, key)) return 'No such team';
    if (!validSteps(steps) || !validPeople(people)) return 'Invalid number of people';
    const vacant = vacancyBlocker(company, teamSeat(key));
    if (vacant) return vacant;
    const cost = hireCost(company, key, steps, people);
    if (teamSize(company, key) + people > S.maxTeam) return `A team tops out at ${S.maxTeam} people`;
    if (cost > budgetLeft(company, teamSeat(key)))
        return `Over budget: recruiting costs $${Math.round(cost / 1000).toLocaleString('en-US')}k`;
    if (company.cash < cost) return 'Not enough cash';
    return null;
}

/** Recruit people into a team (a number of steps, or an exact count), paid from its department's fund. */
export function hire(company: Company, key: string, steps = 1, people = steps * S.step): string | null {
    const blocker = hireBlocker(company, key, steps, people);
    if (blocker) return blocker;
    const cost = hireCost(company, key, steps, people);
    company.cash -= cost;
    company.monthSpend += cost;
    spendFrom(company, teamSeat(key), cost);
    company.staff[key] = teamSize(company, key) + people;
    return null;
}

export function layOffBlocker(company: Company, key: string, steps = 1, people = steps * S.step): string | null {
    if (!teamExists(company, key)) return 'No such team';
    if (!validSteps(steps) || !validPeople(people)) return 'Invalid number of people';
    if (teamSize(company, key) < people) return 'Nobody left to lay off';
    return null;
}

/**
 * Let people go: severance is paid in cash and the board takes note. Nothing stops a team being cut
 * below what its levels need; the levels are lost instead (see updateSupport).
 */
export function layOff(
    state: GameState,
    company: Company,
    key: string,
    steps = 1,
    people = steps * S.step
): string | null {
    const blocker = layOffBlocker(company, key, steps, people);
    if (blocker) return blocker;
    const cost = severance(company, key, steps, people);
    company.cash -= cost;
    company.monthSpend += cost;
    company.staff[key] = teamSize(company, key) - people;
    noteLayoff(company, teamSeat(key));
    if (company.isPlayer) state.board.sentiment = Math.max(0, state.board.sentiment - S.layoffBoard);
    return null;
}

/** Rivals do not manage hiring: each team is as big as its levels and its sales call for. */
export function syncRivalStaff(company: Company): void {
    const next: Record<string, number> = {};
    for (const key of teamKeys(company)) {
        next[key] = Math.max(S.start, teamFloor(company, key), supportNeed(company, key));
        // ...and is as skilled as its highest level needs.
        company.skill[key] = Math.max(0, ...heldLevels(company, key).map((l) => l.skill));
    }
    company.staff = next;
}
