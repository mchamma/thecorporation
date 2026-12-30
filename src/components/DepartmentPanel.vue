<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { COMBOS, DEPTS, INITIATIVE_BY_ID, LEVEL_ICONS, TRACK_ICONS, TRACKS } from '../data/initiatives';
import { factoryWorkers, lineOutput, lineSlots, productivity, shiftBlocker, shiftWages } from '../engine/factory';
import { creditLimit, loanOffer, regionUnitCost } from '../engine/finance';
import {
    actionPlan,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    NOBODY,
    projectCrew,
    timesCompleted,
    isRefit,
    modelSetbacks
} from '../engine/initiatives';
import { effectiveAwareness, effectiveReach, marketingCost, presentMarkets } from '../engine/market';
import { datedPenalty, effectiveAppeal, lifecyclePhase } from '../engine/product';
import { BAND_NAMES, SCRUTINY_KINDS, scrutinyPressure, localPressure } from '../engine/scrutiny';
import {
    HQ,
    hireBlocker,
    hireCost,
    layOffBlocker,
    projectEta,
    salaryOf,
    severance,
    skillName,
    skillOf,
    SKILLS,
    teamFor,
    teamKey,
    teamPayroll,
    teamProjects,
    lapseIn,
    levelCount,
    nextToLapse,
    supportNeed,
    teamSize,
    TOP_SKILL,
    trainBlocker,
    trainCost,
    trainingLeft
} from '../engine/staff';
import {
    annualInterestRate,
    hasCombo,
    interestBreakdown,
    isRegionalTrack,
    isWealthy,
    lvlAvg,
    scrutinyBand
} from '../engine/tracks';
import type { ActiveInitiative, Dept, InitiativeEffect, PayLevel, PricePosition } from '../engine/types';
import {
    hireOfficerBlocker,
    loyaltyFactors,
    loyaltyMood,
    officerOf,
    ROLES,
    salaryAt,
    signingFee,
    TRAITS
} from '../engine/officers';
import { RULES } from '../industries/consumer-electronics';
import { useGameStore } from '../stores/game';
import FactoryArt from './FactoryArt.vue';
import MeetingArt from './MeetingArt.vue';
import OfficerAvatar from './OfficerAvatar.vue';
import PhoneArt from './PhoneArt.vue';
import ScalesArt from './ScalesArt.vue';
import { money, num, pct } from '../utils/format';

/**
 * One screen for every department, always the same four parts:
 *   tabs · a board of round tiles · an inspector for the tile in hand · a status bar.
 * Everything a department can do is a tile. Tapping one fills the inspector, which holds the
 * explanation, the price and the single action. Nothing is collapsed and nothing needs a hover.
 */
type TileState = 'owned' | 'building' | 'ready' | 'blocked' | 'upcoming' | 'info';
interface Tile {
    key: string;
    icon: string;
    badge: string;
    state: TileState;
    progress: number;
    /** Months until this level is lost because the team is too small to keep it running. */
    lapse?: number;
}
interface Lane {
    key: string;
    name: string;
    group: string;
    tiles: Tile[];
}
interface Action {
    /** Name of the person the button is about, for their portrait. */
    avatar?: string;
    label: string;
    sub?: string;
    primary?: boolean;
    disabled?: boolean;
    run: () => void;
}
interface Choice {
    label: string;
    sub?: string;
    on: boolean;
    run: () => void;
}
interface Inspector {
    icon: string;
    /** Name of the person shown, for their portrait in place of the icon. */
    avatar?: string;
    title: string;
    name: string;
    text: string;
    facts: string[];
    price: string;
    status: string;
    /** A running project: how far along it is (0 to 1) and whether it is moving. */
    progress?: { done: number; stalled: boolean };
    why: string;
    actions: Action[];
    choices: Choice[];
}

const props = defineProps<{ dept: Dept }>();
const game = useGameStore();
const p = computed(() => game.player!);
const playing = computed(() => game.state?.status === 'playing');

// --- Where: the region this screen acts on ---
const regions = computed(() =>
    props.dept === 'product' ? [] : presentMarkets(p.value).map((id) => ({ id, name: COUNTRY_BY_ID[id].name }))
);
const region = computed(() => {
    if (props.dept === 'product') return HQ;
    const ids = regions.value.map((t) => t.id);
    if (ids.includes(game.deptRegion)) return game.deptRegion;
    if (game.selectedCountryId && ids.includes(game.selectedCountryId)) return game.selectedCountryId;
    return p.value.homeId;
});
/** Region id for the engine; undefined for the company-wide Product team. */
const where = computed(() => (region.value === HQ ? undefined : region.value));
const here = computed(() => where.value ?? p.value.homeId);
const regionName = computed(() => (where.value ? COUNTRY_BY_ID[where.value].name : 'Company-wide'));
const team = computed(() => teamKey(props.dept, region.value));
/** The home region's screen also carries what is run for the whole company. */
const atHome = computed(() => region.value === p.value.homeId);
/** The region selected on the map, when the company does not sell there: this screen cannot be about it. */
const notEntered = computed(() => {
    const id = game.selectedCountryId;
    if (props.dept === 'product' || !id || p.value.markets[id]?.present) return '';
    return COUNTRY_BY_ID[id]?.name ?? '';
});
/** Product is run from headquarters, so its tab is only offered while the home region is in view. */
const deptDef = computed(() => DEPTS.find((d) => d.id === props.dept)!);
/** The department's chief officer, if the seat is filled. */
const role = computed(() => ROLES[props.dept]);
const chief = computed(() => officerOf(p.value, props.dept));

// --- The board ---
const cmd = game.command;
const SUPPLY_CHAIN = ['hubs', 'supply'];
const POSITIONS: { id: PricePosition; name: string; sub: string; note: string }[] = [
    { id: 'budget', name: 'Budget', sub: '−15%', note: 'More buyers, thin margin.' },
    { id: 'standard', name: 'Standard', sub: 'At par', note: 'Priced at what local buyers expect.' },
    { id: 'premium', name: 'Premium', sub: '+15%', note: 'Fewer buyers, fat margin.' }
];

function trackGroup(id: string, group?: string): string {
    if (props.dept === 'operations') return SUPPLY_CHAIN.includes(id) ? 'Supply chain' : 'Manufacturing';
    if (props.dept === 'governance') return 'Oversight';
    if (props.dept === 'product') return 'Phone';
    return group ?? '';
}

const lanes = computed<Lane[]>(() => {
    const w = where.value;
    const out: Lane[] = [];
    const single = (key: string, name: string, group: string, icon: string, badge: string, state: TileState = 'info') =>
        out.push({ key, name, group, tiles: [{ key, icon, badge, state, progress: 0 }] });
    const building = (defId: InitiativeEffect) => p.value.active.find((a) => a.defId === defId && a.countryId === w);

    // The chief comes first: without one the department cannot start anything.
    single('officer', role.value.title, 'Leadership', '👔', chief.value ? '' : '!', chief.value ? 'owned' : 'ready');

    if (props.dept === 'operations' && w) {
        const m = p.value.markets[w];
        for (const defId of ['factory', 'line'] as const) {
            const a = building(defId);
            out.push({
                key: defId,
                name: defId === 'factory' ? 'Factories' : 'Lines',
                group: 'Factory',
                tiles: [
                    {
                        key: defId,
                        icon: TRACK_ICONS[defId] ?? '•',
                        badge: `${defId === 'factory' ? m.factories : m.lines}`,
                        state: a ? 'building' : initiativeBlocker(p.value, defId, w) ? 'blocked' : 'ready',
                        progress: a ? 1 - a.work / a.total : 0
                    }
                ]
            });
        }
        single('shifts', 'Shifts', 'Factory', '👷', `${m.shifts}`, m.lines ? 'ready' : 'blocked');
    }

    for (const def of TRACKS) {
        if (def.dept !== props.dept) continue;
        // Legal and Audit are bought once, from the home region's screen.
        if (props.dept !== 'product' && !isRegionalTrack(def) && !atHome.value) continue;
        if (def.id === 'emerging_ops' && w && isWealthy(COUNTRY_BY_ID[w])) continue;
        const owned = timesCompleted(p.value, def.id, w);
        const a = p.value.active.find(
            (x) => x.defId === def.id && x.countryId === (isRegionalTrack(def) ? w : undefined)
        );
        const levels = def.levels ?? [];
        const icons = LEVEL_ICONS[def.id] ?? [];
        const tiles: Tile[] = [];
        // A track starts as one tile; the next level appears once the one before it is under way.
        // A track with no last level (phone generations) keeps going: it shows the latest three.
        const endless = def.maxTimes === undefined;
        const last = endless ? owned + (a ? 1 : 0) : Math.min(levels.length - 1, owned + (a ? 1 : 0));
        for (let i = endless ? Math.max(0, last - 2) : 0; i <= last; i++) {
            let state: TileState = 'upcoming';
            if (i < owned) state = 'owned';
            else if (i === owned && a) state = 'building';
            else if (i === owned) state = initiativeBlocker(p.value, def.id, w) ? 'blocked' : 'ready';
            tiles.push({
                key: `${def.id}:${i}`,
                icon: icons[i] ?? TRACK_ICONS[def.id] ?? '•',
                badge: def.id === 'nextgen' ? `G${i + 2}` : `${i + 1}`,
                state,
                progress: state === 'building' ? 1 - a!.work / a!.total : 0
            });
        }
        const going = lapsing.value;
        if (going && going.def.id === def.id) {
            const t = tiles.find((x) => x.key === `${def.id}:${going.held - 1}`);
            if (t) t.lapse = going.months;
        }
        out.push({ key: def.id, name: def.name, group: trackGroup(def.id, def.group), tiles });
    }

    if (props.dept === 'growth') single('price', 'Pricing', 'Company', '🏷️', '');
    if (props.dept === 'product') single('rivals', 'Rival phones', 'Market', '📊', '');
    if (props.dept === 'governance' && atHome.value) single('treasury', 'Treasury', 'Company', '🏦', '');

    const size = teamSize(p.value, team.value);
    const need = supportNeed(p.value, team.value);
    single('team', 'Headcount', 'Team', '👥', size < need ? `${size}/${need}` : `${size}`);
    const skill = skillOf(p.value, team.value);
    const training = trainingLeft(p.value, team.value);
    out.push({
        key: 'skill',
        name: 'Skill',
        group: 'Team',
        tiles: [
            {
                key: 'skill',
                icon: '🎓',
                badge: '★'.repeat(skill + 1),
                state: training ? 'building' : 'info',
                progress: training
                    ? 1 - training / Math.max(1, SKILLS[Math.min(TOP_SKILL, skill + 1)].trainingMonths)
                    : 0
            }
        ]
    });

    for (const c of COMBOS.filter((x) => x.dept === props.dept)) {
        const on = hasCombo(p.value, c.id, w);
        single(`combo:${c.id}`, c.name, 'Bonus', on ? '⭐' : '☆', '', on ? 'owned' : 'upcoming');
    }
    return out;
});

/** Lanes under their headings, in the order the headings first appear. */
const groups = computed(() => {
    const order: string[] = [];
    for (const l of lanes.value) if (!order.includes(l.group)) order.push(l.group);
    return order.map((title) => ({ title, lanes: lanes.value.filter((l) => l.group === title) }));
});

/** The level this screen's team is about to lose for want of people, if it is short. */
const lapsing = computed(() => {
    const top = nextToLapse(p.value, team.value);
    if (!top || teamSize(p.value, team.value) >= supportNeed(p.value, team.value)) return null;
    return { ...top, months: lapseIn(p.value, team.value) };
});
const selected = ref('');
/** Why the last tap could not be carried out, shown in the inspector. */
const note = ref('');
/** The factory or line the player has asked to build and is now choosing how to pay for. */
const paying = ref<'' | 'factory' | 'line'>('');
watch(
    () => [props.dept, region.value],
    () => {
        // An empty chief's seat is the first thing to deal with, so the shortlist opens by itself.
        selected.value = chief.value ? '' : 'officer';
        note.value = '';
        paying.value = '';
    },
    { immediate: true }
);
function pick(key: string) {
    selected.value = key;
    note.value = '';
    paying.value = '';
}

// --- The inspector ---
const blank = (icon: string, title: string): Inspector => ({
    icon,
    title,
    name: '',
    text: '',
    facts: [],
    price: '',
    status: '',
    why: '',
    actions: [],
    choices: []
});

function inspectTrack(defId: InitiativeEffect, index: number): Inspector {
    const w = where.value;
    const def = INITIATIVE_BY_ID[defId];
    const lane = lanes.value.find((l) => l.key === defId);
    const tile = lane?.tiles.find((t) => t.key === `${defId}:${index}`);
    const level = def.levels![Math.min(index, def.levels!.length - 1)];
    const out = blank(tile?.icon ?? '•', defId === 'nextgen' ? def.name : `${def.name} · Level ${index + 1}`);
    out.name = defId === 'nextgen' ? `Generation ${index + 2}` : level.name;
    out.text = level.desc ? `${level.desc} ${def.desc}` : def.desc;
    const rate =
        defId === 'online_ads' ? RULES.tracks.onlineUpkeep : defId === 'mass_media' ? RULES.tracks.massUpkeep : 0;
    if (rate && w) out.facts.push(`Running cost ${money(Math.round(rate * COUNTRY_BY_ID[w].marketSize))}/mo`);
    const kind = SCRUTINY_KINDS.find((k) => k.track === defId);
    if (kind) out.facts.push(`Your average level across regions: ${lvlAvg(p.value, kind.track).toFixed(1)}`);
    if (defId === 'compliance' && w) {
        const local = localPressure(p.value, w);
        const watch = RULES.scrutiny.watch;
        out.facts.push(
            `Regulators in ${COUNTRY_BY_ID[w].name}: ${local} of 100 (${local >= watch ? 'they can bring a case here' : `no cases below ${watch}`}). Driven by your ${pct(p.value.markets[w].share)} share here; each level here cuts it by ${pct(RULES.scrutiny.cutPerLevel)}`
        );
    }
    const N = RULES.newModel;
    if ((N.tracks as readonly string[]).includes(defId))
        out.facts.push(`Built for the current phone: drops ${N.levelsLost} level when a new generation launches`);
    else if (defId === 'ecosystem') out.facts.push('Carries over to every new generation');
    else if (defId === 'nextgen') {
        const back = modelSetbacks(p.value);
        if (back.length)
            out.facts.push(
                `At launch ${back.map((b) => `${b.def.name} falls to level ${b.to}`).join(' and ')}; re-fitting costs ${Math.round(N.refitCost * 100)}% of the usual price`
            );
    }
    if (!tile) return out;
    if (tile.state === 'owned') out.status = '✓ Owned';
    else if (tile.state === 'building') {
        const a = p.value.active.find(
            (x) => x.defId === defId && x.countryId === (isRegionalTrack(def) ? w : undefined)
        );
        out.status = `In progress · ${a ? etaText(projectEta(p.value, a)) : '?'}`;
        if (a) out.progress = progressOf(a);
    } else if (tile.state === 'upcoming') out.status = `Finish level ${index} first`;
    else {
        const plan = actionPlan(p.value, defId, w);
        out.price = money(initiativeCost(p.value, defId, w));
        if (isRefit(p.value, defId))
            out.facts.unshift(
                `Re-fit for generation ${p.value.product.generation}: ${Math.round(N.refitCost * 100)}% of the usual cost and time`
            );
        out.facts.unshift(
            `${plan.months} mo at full speed · needs ${/^[AEIOU]/.test(skillName(plan.skill)) ? 'an' : 'a'} ${skillName(plan.skill)} team`
        );
        out.why = initiativeBlocker(p.value, defId, w) ?? '';
        const buy = () => cmd({ type: 'startInitiative', defId, countryId: w });
        out.actions.push({ label: 'Buy', primary: true, disabled: !!out.why || !playing.value, run: buy });
        if (!out.why || out.why.startsWith(NOBODY)) paceNote(out, defId, w, plan.months);
        offerLoan(out, initiativeCost(p.value, defId, w), 'buy', buy);
    }
    return out;
}

/**
 * When cash is the only thing in the way of a purchase, offer to borrow the difference: the button
 * says how much, at what rate and what it adds to the monthly interest, then borrows and buys.
 */
function offerLoan(out: Inspector, cost: number, verb: string, purchase: () => unknown) {
    if (out.why !== 'Not enough cash' || !playing.value) return;
    const offer = loanOffer(p.value, game.state!.month, cost);
    if (offer.refused) {
        out.why = `Not enough cash. ${offer.refused}.`;
        return;
    }
    out.why = `Not enough cash: you are ${money(cost - p.value.cash)} short. You can borrow it.`;
    out.actions.push({
        label: `Borrow ${money(offer.amount)} and ${verb}`,
        sub: `${pct(offer.rate, 1)} a year · ${money(offer.monthly)}/mo interest`,
        primary: true,
        run: () => {
            if (cmd({ type: 'loan', amount: offer.amount })) purchase();
        }
    });
}

function inspectBuild(defId: 'factory' | 'line'): Inspector {
    const w = here.value;
    const m = p.value.markets[w];
    const F = RULES.supply;
    const out = blank(TRACK_ICONS[defId] ?? '•', defId === 'factory' ? 'Factories' : 'Production lines');
    if (defId === 'factory') {
        out.name = `${m.factories} in ${regionName.value}`;
        out.text = `A plant with ${F.factory.includedLines} production lines and room for ${F.factory.maxLines}. Each one costs more than the last.`;
        out.facts.push(`Upkeep ${money(F.factory.upkeepPerMonth)}/mo each`);
    } else {
        out.name = `${m.lines} of ${lineSlots(p.value, w)}`;
        out.text = `One more line in a factory that has room. A line makes ${num(lineOutput(p.value, w))} phones per shift.`;
        out.facts.push(`Upkeep ${money(F.line.upkeepPerMonth)}/mo each`);
    }
    const a = p.value.active.find((x) => x.defId === defId && x.countryId === w);
    if (a) {
        out.status = `Building · ${etaText(projectEta(p.value, a))}`;
        out.progress = progressOf(a);
        return out;
    }
    out.price = money(initiativeCost(p.value, defId, w));
    out.facts.unshift(`${initiativeDuration(p.value, defId, w)} mo to build`);
    out.facts.push('Paid from cash or a loan, not from the Operations fund');
    // Cash is settled on the next screen, so it is not a reason to stop here.
    const blocker = initiativeBlocker(p.value, defId, w) ?? '';
    out.why = blocker === 'Not enough cash' ? '' : blocker;
    out.actions.push({
        label: defId === 'factory' ? 'Build factory' : 'Add line',
        sub: 'Choose how to pay',
        primary: true,
        disabled: !!out.why || !playing.value,
        run: () => (paying.value = defId)
    });
    return out;
}

/**
 * How to pay for a factory or line: from cash, or financed with a loan. Shown after the player asks
 * to build, so it is always clear where the money comes from and what it leaves behind.
 */
function inspectPayment(defId: 'factory' | 'line'): Inspector {
    const w = here.value;
    const what = defId === 'factory' ? 'factory' : 'production line';
    const cost = initiativeCost(p.value, defId, w);
    const cash = p.value.cash;
    const month = game.state!.month;
    const rate = annualInterestRate(p.value, month);
    const out = blank('🏦', `Pay for the ${what}`);
    out.name = money(cost);
    const build = () => {
        if (cmd({ type: 'startInitiative', defId, countryId: w })) paying.value = '';
    };
    const financed = (amount: number) => () => {
        if (cmd({ type: 'loan', amount })) build();
    };
    const terms = (amount: number) => `${pct(rate, 1)} a year · ${money(Math.round((amount * rate) / 12))}/mo interest`;
    const room = Math.max(0, creditLimit(p.value) - p.value.debt);
    out.facts.push(`Cash in the bank ${money(cash)}`);
    out.facts.push(`Debt ${money(p.value.debt)} of a ${money(creditLimit(p.value))} credit line`);

    if (cash >= cost) {
        out.text = `You have the cash for this ${what}. Pay for it outright, or keep your cash and finance it with a loan.`;
        out.actions.push({
            label: 'Pay from cash',
            sub: `Leaves ${money(cash - cost)} in the bank`,
            primary: true,
            run: build
        });
        const whole = loanOffer({ ...p.value, cash: 0 }, month, cost);
        if (!whole.refused)
            out.actions.push({
                label: `Finance ${money(whole.amount)} with a loan`,
                sub: terms(whole.amount),
                run: financed(whole.amount)
            });
        else out.facts.push(`A loan for the full amount is not available: ${whole.refused.toLowerCase()}`);
    } else {
        const offer = loanOffer(p.value, month, cost);
        out.text = `You are ${money(cost - cash)} short of the price. Do you want to finance the rest with a loan?`;
        if (offer.refused) out.why = `${offer.refused} (${money(room)} left on your credit line).`;
        else
            out.actions.push({
                label: `Yes, borrow ${money(offer.amount)} and build`,
                sub: `${money(Math.max(0, cash))} from cash + loan at ${terms(offer.amount)}`,
                primary: true,
                run: financed(offer.amount)
            });
    }
    out.actions.push({ label: 'Cancel', run: () => (paying.value = '') });
    return out;
}

function inspectShifts(): Inspector {
    const w = here.value;
    const m = p.value.markets[w];
    const out = blank('👷', 'Shifts');
    out.name = `${m.shifts} of ${RULES.supply.shifts.max}`;
    out.text =
        'Every line in this region runs this many shifts. Adding one is immediate; later shifts cost more per worker.';
    out.facts.push(`${num(factoryWorkers(p.value, w))} workers · ${money(shiftWages(p.value, w))}/mo in wages`);
    out.why = note.value;
    out.choices = Array.from({ length: RULES.supply.shifts.max }, (_, i) => i + 1).map((n) => ({
        label: `${n}`,
        sub: `${money(shiftWages(p.value, w, n))}/mo`,
        on: n === m.shifts,
        run: () => {
            note.value = n === m.shifts ? '' : (shiftBlocker(p.value, w, n) ?? '');
            if (!note.value && n !== m.shifts) cmd({ type: 'setShifts', countryId: w, shifts: n });
        }
    }));
    return out;
}

/** Time left on a project; a team with nobody free makes no progress. */
const progressOf = (a: ActiveInitiative) => ({
    done: 1 - a.work / a.total,
    stalled: !Number.isFinite(projectEta(p.value, a))
});
const etaText = (months: number) => (Number.isFinite(months) ? `${months} mo left` : 'stalled: nobody on the team');

/** A hire button for an exact number of people; a refusal is explained under the buttons. */
function hirePeople(out: Inspector, key: string, people: number, label: string, primary = false) {
    const blocker = hireBlocker(p.value, key, 1, people);
    out.actions.push({
        label,
        sub: money(hireCost(p.value, key, 1, people)),
        primary,
        disabled: !playing.value,
        run: () => {
            note.value = blocker ?? '';
            if (!blocker) cmd({ type: 'hire', team: key, people });
        }
    });
}

/**
 * How long a project would really take with the people the team has, and what hiring would buy.
 * A bigger region makes a bigger job, so the full-speed crew grows with sales.
 */
function paceNote(out: Inspector, defId: InitiativeEffect, w: string | undefined, planned: number) {
    const key = teamFor(p.value, defId, w);
    const full = projectCrew(p.value, defId, w);
    const size = teamSize(p.value, key);
    const sharing = teamProjects(p.value, key).length + 1;
    const months = initiativeDuration(p.value, defId, w);
    if (months <= planned) return;
    const split = sharing > 1 ? `, split between ${sharing} projects` : '';
    out.status = Number.isFinite(months)
        ? `Full speed needs ${full} people. This team has ${size}${split}: about ${months} mo instead of ${planned}.`
        : `Full speed needs ${full} people.`;
    hirePeople(out, key, full * sharing - size, `Hire ${full * sharing - size} for full speed`, size <= 0);
    if (note.value) out.why = note.value;
}

function inspectTeam(): Inspector {
    const key = team.value;
    const size = teamSize(p.value, key);
    const need = supportNeed(p.value, key);
    const levels = levelCount(p.value, key);
    const running = teamProjects(p.value, key).length;
    const step = RULES.staff.step;
    const out = blank('👥', `${regionName.value} team`);
    out.name = `${size} ${size === 1 ? 'person' : 'people'}`;
    out.text =
        "People build this team's projects: the more of them, the sooner a project is done. What the team has built also needs people to keep it running, and more of them as sales here grow.";
    out.facts.push(
        levels
            ? `${levels} ${levels === 1 ? 'level' : 'levels'} built: needs ${need} ${need === 1 ? 'person' : 'people'} to keep running`
            : 'Nothing built yet, so nobody is needed to keep it running'
    );
    out.facts.push(running ? `${running} ${running === 1 ? 'project' : 'projects'} running` : 'No projects running');
    out.facts.push(`Payroll ${money(teamPayroll(p.value, key))}/mo`);
    const top = nextToLapse(p.value, key);
    if (size < need && top)
        out.status = `Short by ${need - size}: ${top.def.name} level ${top.held} will be lost in ${lapseIn(p.value, key)} mo`;
    out.why = note.value;
    if (size < need) hirePeople(out, key, need - size, `Hire ${need - size} to keep it`, true);
    hirePeople(out, key, step, `Hire ${step}`, size >= need);
    const going = Math.min(step, size);
    const lb = layOffBlocker(p.value, key, 1, Math.max(1, going));
    out.actions.push({
        label: `Lay off ${Math.max(1, going)}`,
        sub: `${money(severance(p.value, key, 1, going))} severance`,
        disabled: !playing.value || size <= 0,
        run: () => {
            note.value = lb ?? '';
            if (!lb) cmd({ type: 'layOff', team: key, people: going });
        }
    });
    return out;
}

const PAY_LEVELS: { id: PayLevel; name: string }[] = [
    { id: 'below', name: 'Below market' },
    { id: 'market', name: 'At market' },
    { id: 'above', name: 'Above market' }
];
const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

/** The chief's seat: a shortlist of three while it is empty, then the person, their pay and their loyalty. */
function inspectOfficer(): Inspector {
    const r = role.value;
    const out = blank('👔', r.name);
    const o = chief.value;
    if (!o) {
        out.name = 'The seat is empty';
        out.text = `Hire a ${r.title} to open ${r.dept}. Nothing new can be started here, and nobody hired, until you do. Each candidate brings one strength; stronger people cost more.`;
        out.why = note.value;
        (p.value.candidates[props.dept] ?? []).forEach((c, index) => {
            const blocker = hireOfficerBlocker(p.value, props.dept, index);
            out.actions.push({
                avatar: c.name,
                label: `${c.name} · ${RULES.officers.tiers[c.tier].name}`,
                sub: `${TRAITS[c.trait].name}: ${TRAITS[c.trait].effect(c.strength).toLowerCase()} · ${money(salaryAt(p.value, c.rate, 'market'))}/mo + ${money(signingFee(p.value, c))} to sign`,
                disabled: !playing.value,
                run: () => {
                    note.value = blocker ?? '';
                    if (!blocker) cmd({ type: 'hireOfficer', dept: props.dept, index });
                }
            });
        });
        return out;
    }
    const mood = loyaltyMood(o.loyalty);
    out.name = o.name;
    out.avatar = o.name;
    out.text = `${RULES.officers.tiers[o.tier].name}. ${TRAITS[o.trait].name}: ${TRAITS[o.trait].effect(o.strength).toLowerCase()}.`;
    if (o.onboarding > 0) out.text += ` Still settling in: this starts in ${o.onboarding} mo.`;
    out.facts.push(`Salary ${money(salaryAt(p.value, o.rate, o.pay))}/mo, from the ${r.dept} fund`);
    out.facts.push(`Loyalty: ${mood.name} (${Math.round(o.loyalty)} of 100)`);
    for (const f of loyaltyFactors(game.state!, p.value, props.dept))
        out.facts.push(`${f.label}: ${signed(f.value)} a month`);
    if (mood.tone === 'warn' || mood.tone === 'bad')
        out.status = `${mood.name}: a rival may make them an offer. Paying above market wins loyalty back.`;
    out.why = 'Pay follows the market for a company your size, so it rises as you grow.';
    out.choices = PAY_LEVELS.map((l) => ({
        label: l.name,
        sub: `${money(salaryAt(p.value, o.rate, l.id))}/mo`,
        on: o.pay === l.id,
        run: () => cmd({ type: 'setOfficerPay', dept: props.dept, pay: l.id })
    }));
    return out;
}

function inspectSkill(): Inspector {
    const key = team.value;
    const skill = skillOf(p.value, key);
    const out = blank('🎓', `${regionName.value} team skill`);
    out.name = `${'★'.repeat(skill + 1)} ${skillName(skill)}`;
    out.text = `Skill decides which levels this team can build: ${SKILLS.map((k, i) => `${k.name} level ${i + 1}`).join(', ')}.`;
    out.facts.push(`${money(salaryOf(p.value, key))} per person a month`);
    const left = trainingLeft(p.value, key);
    const next = skill < TOP_SKILL ? SKILLS[skill + 1] : null;
    if (left && next) {
        out.status = `Training to ${next.name} · ${left} mo left`;
        out.progress = { done: 1 - left / Math.max(1, next.trainingMonths), stalled: false };
    } else if (!next) out.status = '✓ Top skill';
    else {
        out.price = money(trainCost(p.value, key));
        out.facts.unshift(`${next.trainingMonths} mo · then ${money(next.salaryPerMonth)} per person a month`);
        out.why = trainBlocker(p.value, key) ?? '';
        out.actions.push({
            label: `Train to ${next.name}`,
            primary: true,
            disabled: !!out.why || !playing.value,
            run: () => cmd({ type: 'train', team: key })
        });
    }
    return out;
}

function inspectPrice(): Inspector {
    const now = POSITIONS.find((x) => x.id === p.value.pricePosition)!;
    const out = blank('🏷️', 'Price positioning');
    out.name = now.name;
    out.text = `${now.note} Applies in every region; fine-tune a region's price from its panel on the map.`;
    out.facts.push(`Advertising ${money(marketingCost(p.value))}/mo`);
    out.choices = POSITIONS.map((x) => ({
        label: x.name,
        sub: x.sub,
        on: x.id === now.id,
        run: () => cmd({ type: 'setPricePosition', position: x.id })
    }));
    return out;
}

function inspectTreasury(): Inspector {
    const limit = creditLimit(p.value);
    const out = blank('🏦', 'Treasury');
    out.name = `Debt ${money(p.value.debt)} of ${money(limit)}`;
    const month = game.state!.month;
    out.text = `Borrow against your credit line at ${pct(annualInterestRate(p.value, month), 1)} a year. The limit grows with revenue; the rate falls with Compliance, Audit and years in business.`;
    out.facts.push(`Rate: ${interestBreakdown(p.value, month)}`);
    if (p.value.debt > 0)
        out.facts.push(`Interest ${money(Math.round((p.value.debt * annualInterestRate(p.value, month)) / 12))}/mo`);
    out.facts.push(`Cash ${money(p.value.cash)}`, `Owed by customers ${money(p.value.receivables)}`);
    out.actions.push({
        label: `Borrow ${money(RULES.loanStep)}`,
        primary: true,
        disabled: p.value.debt + RULES.loanStep > limit || !playing.value,
        run: () => cmd({ type: 'loan', amount: RULES.loanStep })
    });
    out.actions.push({
        label: `Repay ${money(Math.min(RULES.loanStep, p.value.debt))}`,
        disabled: p.value.debt <= 0 || p.value.cash <= 0 || !playing.value,
        run: () => cmd({ type: 'repay', amount: RULES.loanStep })
    });
    return out;
}

function inspectRivals(): Inspector {
    const out = blank('📊', 'Phones on the market');
    const behind = p.value.genBehind;
    const mine = effectiveAppeal(p.value.product) - datedPenalty(behind);
    out.name = `Yours: generation ${p.value.product.generation}, appeal ${mine.toFixed(0)}`;
    out.text = `Your phone is ${Math.round(p.value.product.ageMonths)} months old (${lifecyclePhase(p.value.product.ageMonths)}). Appeal fades with age until the next generation.`;
    const N = RULES.newModel;
    out.facts.push(
        behind
            ? `${behind} ${behind === 1 ? 'generation' : 'generations'} behind the newest phone on sale: appeal −${datedPenalty(behind)}`
            : `Being behind the newest phone on sale costs ${N.behindAppeal} appeal a generation, up to ${N.behindMax}`
    );
    for (const r of game.state!.companies) {
        if (r.isPlayer || r.bankrupt) continue;
        out.facts.push(
            `${r.name}: generation ${r.product.generation}, appeal ${(effectiveAppeal(r.product) - datedPenalty(r.genBehind)).toFixed(0)}`
        );
    }
    return out;
}

function inspectCombo(id: string): Inspector {
    const c = COMBOS.find((x) => x.id === id)!;
    const on = hasCombo(p.value, c.id, where.value);
    const out = blank(on ? '⭐' : '☆', 'Bonus');
    out.name = c.name;
    out.text = c.desc;
    out.status = on ? '✓ Active' : `Needs ${c.needs.map(([t, l]) => `${INITIATIVE_BY_ID[t].name} ${l}`).join(' + ')}`;
    return out;
}

const inspector = computed<Inspector | null>(() => {
    const key = selected.value;
    if (!key || !lanes.value.some((l) => l.tiles.some((t) => t.key === key))) return null;
    if (key === 'factory' || key === 'line') return paying.value === key ? inspectPayment(key) : inspectBuild(key);
    if (key === 'shifts') return inspectShifts();
    if (key === 'officer') return inspectOfficer();
    if (key === 'team') return inspectTeam();
    if (key === 'skill') return inspectSkill();
    if (key === 'price') return inspectPrice();
    if (key === 'treasury') return inspectTreasury();
    if (key === 'rivals') return inspectRivals();
    if (key.startsWith('combo:')) return inspectCombo(key.slice(6));
    const [id, index] = key.split(':');
    return inspectTrack(id as InitiativeEffect, Number(index));
});

// --- The status bar: the budget and the three things this department moves ---
interface Meter {
    label: string;
    value: string;
    fill: number;
    tone: '' | 'warn' | 'bad';
    /** Tile the meter opens when tapped. */
    opens?: string;
}
/** People on this screen's team against the number its built levels need. */
const teamMeter = computed<Meter>(() => {
    const have = teamSize(p.value, team.value);
    const need = supportNeed(p.value, team.value);
    const going = lapsing.value;
    return {
        label: going ? 'Team short' : 'Team capacity',
        value: going
            ? `${have} of ${need} · lost in ${going.months} mo`
            : need
              ? `${have} of ${need} needed`
              : `${have} ${have === 1 ? 'person' : 'people'}`,
        fill: need ? Math.min(1, have / need) : have ? 1 : 0,
        tone: going ? 'bad' : need && have === need ? 'warn' : '',
        opens: 'team'
    };
});
const meters = computed<Meter[]>(() => [teamMeter.value, ...deptMeters.value]);
const deptMeters = computed<Meter[]>(() => {
    const m = p.value.markets[here.value];
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    if (props.dept === 'growth')
        return [
            { label: 'Awareness', value: pct(m.awareness), fill: clamp(m.awareness), tone: '' },
            { label: 'Reach', value: pct(m.reach), fill: clamp(m.reach), tone: '' },
            { label: 'Share here', value: pct(m.share, 1), fill: clamp(m.share * 2), tone: '' }
        ];
    if (props.dept === 'product') {
        const appeal = effectiveAppeal(p.value.product) - datedPenalty(p.value.genBehind);
        const age = Math.round(p.value.product.ageMonths);
        return [
            { label: 'Appeal', value: appeal.toFixed(0), fill: clamp(appeal / 100), tone: '' },
            {
                label: 'Phone age',
                value: `${age} mo`,
                fill: clamp(age / 48),
                tone: age > 36 ? 'bad' : age > 24 ? 'warn' : ''
            },
            {
                label: 'Generation',
                value: `${p.value.product.generation}`,
                fill: clamp(p.value.product.generation / 4),
                tone: ''
            }
        ];
    }
    if (props.dept === 'operations') {
        const demand = Math.floor(m.demand);
        const met = demand ? m.units / demand : 1;
        const prod = productivity(p.value, here.value);
        return [
            {
                label: 'Capacity',
                value: `${num(m.capacity)}/mo`,
                fill: clamp(demand ? m.capacity / demand : 1),
                tone: ''
            },
            {
                label: 'Demand met',
                value: pct(met),
                fill: clamp(met),
                tone: met < 0.6 ? 'bad' : met < 0.95 ? 'warn' : ''
            },
            {
                label: 'Unit cost',
                value: `$${regionUnitCost(game.state!, p.value, here.value)}`,
                fill: clamp(prod.automation + prod.skill + 0.05),
                tone: ''
            }
        ];
    }
    return SCRUTINY_KINDS.map((k) => {
        const value = Math.round(p.value.scrutiny[k.id]);
        const band = scrutinyBand(p.value, k.id);
        const target = scrutinyPressure(game.state!, p.value, k.id);
        return {
            label: k.name,
            value: `${value} ${BAND_NAMES[band]}${target > value + 1 ? ' ▲' : target < value - 1 ? ' ▼' : ''}`,
            fill: clamp(value / 100),
            tone: band >= 2 ? 'bad' : band === 1 ? 'warn' : ''
        } as Meter;
    });
});

// --- The picture shown while nothing is selected ---
/** Phones move in or out of this region: it is supplied from home, or it is home and supplies others. */
const trucks = computed(() => {
    const m = p.value.markets[here.value];
    if (here.value !== p.value.homeId) return m.transfer || m.shipped > 0;
    return presentMarkets(p.value).some((r) => r !== p.value.homeId && p.value.markets[r].transfer);
});
const worstScrutiny = computed(() => {
    const top = [...SCRUTINY_KINDS].sort((a, b) => p.value.scrutiny[b.id] - p.value.scrutiny[a.id])[0];
    return { value: p.value.scrutiny[top.id], band: scrutinyBand(p.value, top.id) };
});
/** Two or three figures under the picture: label, value and an optional colour class. */
const artFacts = computed((): [string, string, string?][] => {
    const m = p.value.markets[here.value];
    if (props.dept === 'growth')
        return [
            ['Team', `${teamSize(p.value, team.value)} ${teamSize(p.value, team.value) === 1 ? 'person' : 'people'}`],
            ['Awareness', pct(effectiveAwareness(p.value, here.value))],
            ['Reach', pct(effectiveReach(p.value, here.value))]
        ];
    if (props.dept === 'operations')
        return [
            ['Lines', `${m.lines} of ${lineSlots(p.value, here.value)}`],
            ['Shifts', `${m.shifts}`],
            ['Capacity', `${num(m.capacity)}/mo`],
            ['In stock', num(m.inventory)]
        ];
    return SCRUTINY_KINDS.map((k) => {
        const band = scrutinyBand(p.value, k.id);
        return [k.name, `${Math.round(p.value.scrutiny[k.id])} ${BAND_NAMES[band]}`, 'band' + band];
    });
});

/** The one line that needs saying before anything else, if any. */
const alert = computed(() => {
    if (!chief.value) return `${role.value.dept} has no ${role.value.title}. Hire one to open this department.`;
    if (p.value.funds[props.dept] < 0)
        return `This department's fund is overdrawn by ${money(-p.value.funds[props.dept])}. Nothing can be bought until it recovers.`;
    const need = supportNeed(p.value, team.value);
    const have = teamSize(p.value, team.value);
    const top = nextToLapse(p.value, team.value);
    if (have < need && top)
        return `This team cannot support what it has built: ${have} of the ${need} people needed. ${top.def.name} level ${top.held} will be lost in ${lapseIn(p.value, team.value)} mo. Hire under Headcount.`;
    if (props.dept === 'growth' && p.value.marketingPaused)
        return 'The Marketing fund cannot cover advertising, so awareness is fading.';
    return '';
});
</script>

<template>
    <div class="dept-screen" role="dialog" :aria-label="DEPTS.find((d) => d.id === dept)!.name">
        <header class="dept-title">
            <OfficerAvatar v-if="chief" :name="chief.name" :region="p.homeId" />
            <span v-else class="ico">{{ deptDef.icon }}</span>
            <div>
                <h2>
                    {{ deptDef.name }}<span v-if="where" class="where"> · {{ regionName }}</span>
                </h2>
                <div v-if="notEntered" class="elsewhere">
                    You do not sell in {{ notEntered }} yet, so this is {{ regionName }}. Enter {{ notEntered }} from
                    its panel on the map.
                </div>
                <div v-else-if="dept === 'governance' && !atHome" class="muted hq-note">
                    Compliance is built here. Legal, Audit and Treasury are run from
                    {{ COUNTRY_BY_ID[p.homeId].name }}.
                </div>
                <div v-else-if="chief" class="muted small">
                    {{ role.title }} {{ chief.name }} · {{ loyaltyMood(chief.loyalty).name }}
                </div>
                <div v-else class="muted small">{{ deptDef.blurb }}</div>
            </div>
            <span v-if="game.speed > 0" class="held">⏸ Time paused while this is open</span>
            <button class="close" aria-label="Close" @click="game.panel = null">✕</button>
        </header>

        <div v-if="regions.length > 1" class="dept-regions" role="tablist" aria-label="Region">
            <button
                v-for="r in regions"
                :key="r.id"
                role="tab"
                :aria-selected="r.id === region"
                :class="{ on: r.id === region }"
                @click="game.deptRegion = r.id"
            >
                {{ r.name }}
            </button>
        </div>
        <p v-if="alert" class="dept-alert">⚠ {{ alert }}</p>

        <div class="dept-main">
            <div class="dept-board">
                <section v-for="g in groups" :key="g.title" class="dept-group">
                    <h4 v-if="g.title">{{ g.title }}</h4>
                    <div class="tiles" role="list">
                        <div v-for="lane in g.lanes" :key="lane.key" class="lane" role="listitem">
                            <div class="chain">
                                <button
                                    v-for="t in lane.tiles"
                                    :key="t.key"
                                    class="node"
                                    :class="[t.state, { sel: selected === t.key, lapsing: t.lapse }]"
                                    :style="{ '--p': t.progress }"
                                    :aria-label="`${lane.name}${lane.tiles.length > 1 || t.badge ? ' ' + t.badge : ''}: ${t.state}`"
                                    @click="pick(t.key)"
                                >
                                    <span class="ico">{{ t.icon }}</span>
                                    <span v-if="t.badge" class="num">{{ t.badge }}</span>
                                    <span v-if="t.lapse" class="lapse">Lost in {{ t.lapse }} mo</span>
                                </button>
                            </div>
                            <div class="lane-name">{{ lane.name }}</div>
                        </div>
                    </div>
                </section>
            </div>

            <aside class="inspector" aria-live="polite">
                <template v-if="inspector">
                    <div class="insp-head">
                        <OfficerAvatar v-if="inspector.avatar" :name="inspector.avatar" :region="p.homeId" />
                        <span v-else class="insp-ico">{{ inspector.icon }}</span>
                        <div>
                            <div class="muted small">{{ inspector.title }}</div>
                            <b>{{ inspector.name }}</b>
                        </div>
                    </div>
                    <p class="insp-text">{{ inspector.text }}</p>
                    <ul v-if="inspector.facts.length" class="insp-facts">
                        <li v-for="f in inspector.facts" :key="f">{{ f }}</li>
                    </ul>
                    <div class="insp-foot">
                        <p v-if="inspector.status" class="insp-status">{{ inspector.status }}</p>
                        <div
                            v-if="inspector.progress"
                            class="insp-progress"
                            :class="{ stalled: inspector.progress.stalled }"
                            role="progressbar"
                            aria-valuemin="0"
                            aria-valuemax="100"
                            :aria-valuenow="Math.round(inspector.progress.done * 100)"
                        >
                            <div class="bar"><i :style="{ width: inspector.progress.done * 100 + '%' }"></i></div>
                            <span>
                                {{ inspector.progress.stalled ? 'Stalled · ' : ''
                                }}{{ Math.round(inspector.progress.done * 100) }}%
                            </span>
                        </div>
                        <p v-if="inspector.why" class="insp-why">{{ inspector.why }}</p>
                        <div v-if="inspector.price" class="insp-price">{{ inspector.price }}</div>
                        <div v-if="inspector.choices.length" class="segmented" role="radiogroup">
                            <button
                                v-for="c in inspector.choices"
                                :key="c.label"
                                role="radio"
                                :aria-checked="c.on"
                                :class="{ on: c.on }"
                                :disabled="!playing"
                                @click="c.run"
                            >
                                {{ c.label }}
                                <small v-if="c.sub">{{ c.sub }}</small>
                            </button>
                        </div>
                        <div v-if="inspector.actions.length" class="insp-actions">
                            <button
                                v-for="a in inspector.actions"
                                :key="a.label"
                                class="btn big"
                                :class="{ primary: a.primary, person: !!a.avatar }"
                                :disabled="a.disabled"
                                @click="a.run"
                            >
                                <OfficerAvatar v-if="a.avatar" :name="a.avatar" :region="p.homeId" />
                                <span>{{ a.label }}</span>
                                <small v-if="a.sub">{{ a.sub }}</small>
                            </button>
                        </div>
                    </div>
                </template>
                <div v-else-if="dept === 'product'" class="insp-empty">
                    <PhoneArt
                        :generation="p.product.generation"
                        :appeal="Math.round(effectiveAppeal(p.product) - datedPenalty(p.genBehind))"
                        :age="Math.round(p.product.ageMonths)"
                        :phase="lifecyclePhase(p.product.ageMonths)"
                        :name="p.name"
                    />
                    <p class="muted">Your phone. Tap an icon to see what it does.</p>
                </div>
                <div v-else class="insp-empty">
                    <MeetingArt
                        v-if="dept === 'growth'"
                        :awareness="effectiveAwareness(p, here)"
                        :reach="effectiveReach(p, here)"
                        :people="teamSize(p, team)"
                        :chief="!!chief"
                    />
                    <FactoryArt
                        v-else-if="dept === 'operations'"
                        :factories="p.markets[here].factories"
                        :lines="p.markets[here].lines"
                        :slots="lineSlots(p, here)"
                        :shifts="p.markets[here].shifts"
                        :trucks="trucks"
                    />
                    <ScalesArt v-else :value="worstScrutiny.value" :band="worstScrutiny.band" />
                    <dl class="art-facts">
                        <template v-for="f in artFacts" :key="f[0]">
                            <dt>{{ f[0] }}</dt>
                            <dd :class="f[2]">{{ f[1] }}</dd>
                        </template>
                    </dl>
                    <p class="muted">Tap an icon to see what it does.</p>
                </div>
            </aside>
        </div>

        <footer class="dept-bar">
            <button class="budget" aria-label="Adjust budgets" @click="game.panel = 'budget'">
                <span class="muted small">Budget · {{ Math.round(p.budgetShare[dept] * 100) }}%</span>
                <b :class="{ neg: p.funds[dept] < 0 }">{{ money(p.funds[dept]) }}</b>
            </button>
            <div
                v-for="m in meters"
                :key="m.label"
                class="dmeter"
                :class="[m.tone, { tap: m.opens }]"
                @click="m.opens && pick(m.opens)"
            >
                <div class="dmeter-head">
                    <span>{{ m.label }}</span><b>{{ m.value }}</b>
                </div>
                <div class="dmeter-bar"><i :style="{ width: m.fill * 100 + '%' }"></i></div>
            </div>
        </footer>
    </div>
</template>
