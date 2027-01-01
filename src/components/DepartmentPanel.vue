<script setup lang="ts">
import { computed, nextTick, ref, toRaw, watch } from 'vue';
import { COUNTRY_BY_ID } from '../data/countries';
import { COMBOS, DEPTS, FUNDS, INITIATIVE_BY_ID, LEVEL_ICONS, TRACK_ICONS, TRACKS } from '../data/initiatives';
import {
    factoriesComing,
    factoryWorkers,
    lineOutput,
    lineRoom,
    lineSlots,
    regionCapacity,
    shiftBlocker,
    shiftWages
} from '../engine/factory';
import { creditLimit, regionUnitCost, termLimit, termRate, termPayment, termLoanBlocker } from '../engine/finance';
import {
    actionPlan,
    firmBlocker,
    firmBusy,
    firmName,
    cancelRefund,
    firmOffer,
    initiativeBlocker,
    initiativeCost,
    initiativeDuration,
    projectCrew,
    timesCompleted,
    isCapex,
    isRefit,
    modelSetbacks
} from '../engine/initiatives';
import {
    awarenessCeiling,
    countryRunningCost,
    effectiveAwareness,
    effectiveReach,
    marketingCost,
    presentMarkets,
    reachPlateau
} from '../engine/market';
import { recallRisk } from '../engine/events';
import { termDebt } from '../engine/debt';
import { equityBlocker, equityOffer } from '../engine/stock';
import { datedPenalty, effectiveAppeal, lifecyclePhase, refreshedAge } from '../engine/product';
import { BAND_NAMES, SCRUTINY_KINDS, fightOdds, lossBill, scrutinyPressure, localPressure } from '../engine/scrutiny';
import {
    HQ,
    hireBlocker,
    teamSeat,
    hireCost,
    layOffBlocker,
    projectEta,
    salaryOf,
    severance,
    skillName,
    programmeFor,
    teamTitle,
    skillOf,
    skillSaving,
    SKILLS,
    teamFor,
    teamKey,
    teamPayroll,
    teamProjects,
    crewFor,
    coveredBy,
    crewCap,
    crewShares,
    crewWith,
    financeTeam,
    onLoan,
    consultantCost,
    consultants,
    levelCount,
    supportNeed,
    teamSize,
    TOP_SKILL,
    trainBlocker,
    trainCost,
    trainingLeft,
    levelsUnderWay,
    supportNeedSoon,
    supportNeedAhead
} from '../engine/staff';
import {
    annualInterestRate,
    hasCombo,
    phoneClass,
    interestBreakdown,
    isRegionalTrack,
    isWealthy,
    lvlAvg,
    scrutinyBand,
    agingRate,
    awarenessSpeedMult,
    loyaltyMult,
    reachSpeedMult,
    trackAppeal
} from '../engine/tracks';
import type { ActiveInitiative, Company, Dept, InitiativeEffect, PayLevel, PricePosition, Seat } from '../engine/types';
import {
    seatOf,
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
import OsArt from './OsArt.vue';
import PhoneArt from './PhoneArt.vue';
import ScalesArt from './ScalesArt.vue';
import TeamArt from './TeamArt.vue';
import { dateLabel, money, num, pct } from '../utils/format';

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
    /** A consulting firm is speeding this one up. */
    firm?: boolean;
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
    /** A small title over the label, saying what kind of thing the button is about. */
    over?: string;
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
/** An icon in the inspector that switches what it shows: a sub-action or a level. */
interface Pick {
    icon: string;
    badge: string;
    label: string;
    state: TileState;
    progress: number;
    on: boolean;
    run: () => void;
}
/** The crew dial on a project: how many people to put on it, and what that choice costs and takes. */
interface Dial {
    min: number;
    max: number;
    value: number;
    note: string;
    set: (n: number) => void;
}
interface Inspector {
    dial?: Dial;
    icon: string;
    /** Name of the person shown, for their portrait in place of the icon. */
    avatar?: string;
    title: string;
    name: string;
    text: string;
    facts: string[];
    /** The memos this officer has on file, newest first, shown under their details. */
    memos?: { title: string; text: string; when: string; rows?: { name: string; value: string; me?: boolean }[] }[];
    price: string;
    status: string;
    /** A running project: how far along it is (0 to 1) and whether it is moving. */
    progress?: { done: number; stalled: boolean; label?: string };
    why: string;
    actions: Action[];
    choices: Choice[];
    /** The sub-actions of a main action (Phone: design, performance, next generation), to switch between them. */
    parts?: Pick[];
    /** A track's levels, to switch the inspector between them. */
    levels?: Pick[];
    /** Headings over the sub-action icons, each spanning that many of them. */
    heads?: { title: string; span: number }[];
    /** On the phone overview: the one main action under the handset (the next generation). */
    main?: { label: string; run: () => void };
    /** Figures shown as a table in full ink: the phones on sale. */
    rows?: { name: string; value: string; me?: boolean }[];
    /** A small icon in the pane's top-right corner that opens something on the side (the competitor analysis). */
    corner?: { icon: string; label: string; run: () => void };
    /** A way back to the overview from one of its sub-actions. */
    back?: { label: string; run: () => void };
    /** Show the software as a home screen: the overview of the Operating system action. */
    software?: boolean;
    /** Show the plant: the overview of the Factory action. */
    plant?: boolean;
    /** Show the team as people at desks: the overview of the Team action. */
    team?: boolean;
    /** Show the phone itself: the overview of the Phone action. */
    phone?: boolean;
    /** The team's people by what they are doing, and what each running project has: the capacity plan. */
    plan?: {
        have: number;
        upkeep: number;
        building: number;
        /** People lent to markets that are opening. */
        loan: number;
        free: number;
        /** Where upkeep is heading as sales grow, if it is more than today. */
        ahead: number;
        projects: { name: string; people: string; eta: string; stalled: boolean }[];
    };
    /** What a project asks for before it is bought: time, people, skill and upkeep, as tiles. */
    needs?: Need[];
}
/** One requirement of a project. Amber when it will hurt, red when it stops the project. */
interface Need {
    icon: string;
    label: string;
    value: string;
    sub?: string;
    tone: '' | 'warn' | 'bad';
    /** Small figures under the value: how many are needed, and how many of them you have. */
    dots?: { total: number; on: number };
    /** Where the player can do something about it. */
    run?: () => void;
}

/** `finance` shows Governance's money side (audit, borrowing, equity) on a screen of its own; the rest is Legal. */
const props = defineProps<{ dept: Dept; finance?: boolean }>();
const game = useGameStore();
const p = computed(() => game.player!);
const playing = computed(() => game.state?.status === 'playing');

// --- Where: the region this screen acts on ---
const regions = computed(() =>
    props.dept === 'product' || props.finance
        ? []
        : presentMarkets(p.value).map((id) => ({ id, name: COUNTRY_BY_ID[id].name }))
);
const region = computed(() => {
    if (props.dept === 'product') return HQ;
    // Finance is run from headquarters.
    if (props.finance) return p.value.homeId;
    const ids = regions.value.map((t) => t.id);
    if (ids.includes(game.deptRegion)) return game.deptRegion;
    if (game.selectedCountryId && ids.includes(game.selectedCountryId)) return game.selectedCountryId;
    return p.value.homeId;
});
/** Cases waiting for an answer in each region's Legal office, for the region tabs. */
function waiting(regionId: string): number {
    if (props.dept !== 'governance' || props.finance) return 0;
    return (p.value.claims ?? []).filter((c) => (c.countryId ?? p.value.homeId) === regionId).length;
}
/** Region id for the engine; undefined for the company-wide Engineering team. */
const where = computed(() => (region.value === HQ ? undefined : region.value));
const here = computed(() => where.value ?? p.value.homeId);
const regionName = computed(() => (where.value ? COUNTRY_BY_ID[where.value].name : 'Company-wide'));
const team = computed(() => (props.finance ? financeTeam(p.value) : teamKey(props.dept, region.value)));
/** The home region's screen also carries what is run for the whole company. */
const atHome = computed(() => region.value === p.value.homeId);
/** The region selected on the map, when the company does not sell there: this screen cannot be about it. */
const notEntered = computed(() => {
    const id = game.selectedCountryId;
    if (props.dept === 'product' || !id || p.value.markets[id]?.present) return '';
    return COUNTRY_BY_ID[id]?.name ?? '';
});
/** Engineering is run from headquarters, so its tab is only offered while the home region is in view. */
const deptDef = computed(() => DEPTS.find((d) => d.id === props.dept)!);
/** The department's chief officer, if the seat is filled. */
/** Whose seat this screen shows: the department's chief; in Governance, the CLO on Legal and the CFO on Finance. */
const seat = computed<Seat>(() => (props.dept === 'governance' && !props.finance ? 'legal' : props.dept));
const role = computed(() => ROLES[seat.value]);
const chief = computed(() => officerOf(p.value, seat.value));

// --- The board ---
const cmd = game.command;
const SUPPLY_CHAIN = ['hubs', 'supply'];
const POSITIONS: { id: PricePosition; name: string; sub: string; note: string }[] = [
    { id: 'budget', name: 'Budget', sub: '−15%', note: 'More buyers, thin margin.' },
    { id: 'standard', name: 'Standard', sub: 'At par', note: 'Priced at what local buyers expect.' },
    { id: 'premium', name: 'Premium', sub: '+15%', note: 'Fewer buyers, fat margin.' }
];

function trackGroup(id: string, group?: string): string {
    // Automation works on the lines, so it sits with the factory; what is left of manufacturing is the phone's cost.
    if (props.dept === 'operations')
        return id === 'automation' ? 'Factory' : SUPPLY_CHAIN.includes(id) ? 'Supply chain' : 'Product cost';
    if (props.dept === 'governance') return 'Oversight';
    return group ?? '';
}

const levelIcon = (defId: InitiativeEffect, index: number) =>
    (LEVEL_ICONS[defId] ?? [])[index] ?? TRACK_ICONS[defId] ?? '•';

/** Where a track stands in this screen's region: levels owned, the one under way and the state of each. */
function trackLevels(defId: InitiativeEffect) {
    const w = where.value;
    const def = INITIATIVE_BY_ID[defId];
    const owned = timesCompleted(p.value, defId, w);
    const running = p.value.active.find(
        (x) => x.defId === defId && x.countryId === (isRegionalTrack(def) ? w : undefined)
    );
    // A track with no last level (phone generations) keeps going: it offers the last one, this one and the next.
    const endless = def.maxTimes === undefined;
    const count = def.levels?.length ?? 0;
    const current = endless ? owned : Math.min(owned, count - 1);
    const indices: number[] = [];
    for (let i = endless ? Math.max(0, owned - 1) : 0; i <= (endless ? owned + 1 : count - 1); i++) indices.push(i);
    const stateOf = (i: number): TileState => {
        if (i < owned) return 'owned';
        if (i > owned) return 'upcoming';
        if (running) return 'building';
        return initiativeBlocker(p.value, defId, w) ? 'blocked' : 'ready';
    };
    return { owned, running, endless, count, current, indices, stateOf };
}

/**
 * Engineering has two main actions, each with sub-actions chosen in the inspector: everything about
 * the phone itself, and the software platform the company keeps across generations.
 */
type PartKey = InitiativeEffect | 'rivals';
const MAINS: {
    key: string;
    name: string;
    icon: string;
    /** `next` marks a sub-action that is about the phone after this one, shown apart from the rest. */
    parts: { key: PartKey; label: string; next?: boolean }[];
}[] = [
    {
        key: 'phone',
        name: 'Phone',
        icon: '📱',
        parts: [
            { key: 'design', label: 'Design' },
            { key: 'performance', label: 'Performance' },
            { key: 'nextgen', label: 'Next gen', next: true },
            { key: 'rivals', label: 'Rivals', next: true }
        ]
    },
    {
        key: 'os',
        name: 'Operating system',
        icon: '💿',
        parts: [
            { key: 'os', label: 'System' },
            { key: 'ecosystem', label: 'Ecosystem' }
        ]
    }
];
/** Where a sub-action stands: its state and a short word for its tab. */
function partStatus(key: PartKey): { icon: string; state: TileState; badge: string; progress: number } {
    if (key === 'rivals') return { icon: '📊', state: 'info', badge: '', progress: 0 };
    const t = trackLevels(key);
    return {
        icon: levelIcon(key, t.current),
        state: t.stateOf(t.current),
        badge: t.endless ? `G${t.owned + 2}` : `${t.owned}/${t.count}`,
        progress: t.running ? 1 - t.running.work / t.running.total : 0
    };
}

// Finance's own tiles. Team is not listed: Legal and Finance each show their own.
const FINANCE_LANES = ['budgets', 'audit', 'financing'];
const lanes = computed<Lane[]>(() => {
    // Until the chief is hired the department has nothing to offer: only the seat shows. Legal's
    // docket stays, because a case still has to be answered.
    if (!chief.value) return allLanes.value.filter((l) => l.key === 'officer' || l.key === 'docket');
    if (props.dept === 'governance')
        return allLanes.value.filter((l) =>
            props.finance
                ? l.key === 'officer' || l.key === 'team' || l.key === 'docket' || FINANCE_LANES.includes(l.key)
                : !FINANCE_LANES.includes(l.key)
        );
    return allLanes.value;
});
const allLanes = computed<Lane[]>(() => {
    const w = where.value;
    const out: Lane[] = [];
    const single = (key: string, name: string, group: string, icon: string, badge: string, state: TileState = 'info') =>
        out.push({ key, name, group, tiles: [{ key, icon, badge, state, progress: 0 }] });
    const building = (defId: InitiativeEffect) => p.value.active.find((a) => a.defId === defId && a.countryId === w);

    // The chief comes first: without one the department cannot start anything.
    single('officer', role.value.title, 'Leadership', '👔', chief.value ? '' : '!', chief.value ? 'owned' : 'ready');

    // Legal's docket for this region: cases waiting for an answer, then cases in court. A regulator's
    // case belongs to the region that brought it; lawsuits and audit disputes are handled at home.
    if (props.dept === 'governance') {
        // Audit issues are Finance's to answer; everything else is Legal's.
        const mine = (c: { countryId?: string; kind: string }) =>
            (c.countryId ?? p.value.homeId) === here.value && (c.kind === 'auditors') === !!props.finance;
        const kindIcon = (k: string) => SCRUTINY_KINDS.find((x) => x.id === k)!.icon;
        const tiles: Tile[] = [
            ...(p.value.claims ?? []).filter(mine).map((c): Tile => ({
                key: `claim:${c.uid}`,
                icon: kindIcon(c.kind),
                badge: `${c.left}`,
                state: 'ready',
                progress: 0
            })),
            ...p.value.cases.filter(mine).map((c): Tile => ({
                key: `case:${p.value.cases.indexOf(c)}`,
                icon: '🏛️',
                badge: `${c.left}`,
                state: 'building',
                progress: 1 - c.left / c.total
            }))
        ];
        if (tiles.length)
            out.push({
                key: 'docket',
                name: props.finance ? 'Disputes' : 'Cases',
                // Legal keeps a docket; Finance has findings from its auditors.
                group: props.finance ? 'Audit findings' : 'Docket',
                tiles
            });
    }

    if (props.dept === 'operations' && w) {
        // One icon for the plant: its factories, lines and shifts are chosen in the inspector.
        const m = p.value.markets[w];
        const a = building('factory') ?? building('line');
        const open = (['factory', 'line'] as const).some((id) => !initiativeBlocker(p.value, id, w));
        out.push({
            key: 'plant',
            name: 'Factory',
            group: 'Factory',
            tiles: [
                {
                    key: 'plant',
                    icon: TRACK_ICONS.factory ?? '🏭',
                    badge: `${m.factories}`,
                    state: a ? 'building' : open ? 'ready' : 'blocked',
                    progress: a ? 1 - a.work / a.total : 0,
                    firm: !!a?.firm
                }
            ]
        });
    }

    // One icon per track: it shows the level you are on, and its levels are chosen in the inspector.
    const trackLane = (id: InitiativeEffect, group: string) => {
        const t = trackLevels(id);
        out.push({
            key: id,
            name: INITIATIVE_BY_ID[id].name,
            group,
            tiles: [
                {
                    key: id,
                    icon: levelIcon(id, t.current),
                    badge: t.endless ? `G${t.owned + 2}` : `${t.owned}/${t.count}`,
                    state: t.stateOf(t.current),
                    progress: t.running ? 1 - t.running.work / t.running.total : 0,
                    firm: !!t.running?.firm
                }
            ]
        });
    };

    // Engineering reads as three things: the phone on sale now (with what was built for it), the
    // phone that replaces it, and the platform the company keeps.
    if (props.dept === 'product')
        for (const main of MAINS) {
            const tracks = main.parts
                .filter((x) => x.key !== 'rivals')
                .map((x) => trackLevels(x.key as InitiativeEffect));
            const states = tracks.map((t) => t.stateOf(t.current));
            const running = tracks.find((t) => t.running)?.running;
            const own = tracks[0];
            out.push({
                key: main.key,
                name: main.name,
                group: 'Product',
                tiles: [
                    {
                        key: main.key,
                        icon: main.icon,
                        badge: main.key === 'phone' ? `G${p.value.product.generation}` : `${own.owned}/${own.count}`,
                        state: running
                            ? 'building'
                            : states.includes('ready')
                              ? 'ready'
                              : states.every((s) => s === 'owned')
                                ? 'owned'
                                : 'blocked',
                        progress: running ? 1 - running.work / running.total : 0,
                        firm: tracks.some((t) => t.running?.firm)
                    }
                ]
            });
        }

    for (const def of TRACKS) {
        if (def.dept !== props.dept || props.dept === 'product') continue;
        // Legal and Audit are bought once, from the home region's screen.
        if (!isRegionalTrack(def) && !atHome.value) continue;
        if (def.id === 'emerging_ops' && w && isWealthy(COUNTRY_BY_ID[w])) continue;
        trackLane(def.id, trackGroup(def.id, def.group));
    }

    if (props.dept === 'growth') single('price', 'Pricing', 'Company', '🏷️', '');
    if (props.dept === 'governance' && atHome.value) {
        const owedLong = termDebt(p.value);
        single('budgets', 'Budgets', 'Budgets', '🧮', '');
        // One icon for raising money: the credit line, term loans and selling shares are chosen in the inspector.
        const owed = p.value.debt + owedLong;
        single('financing', 'Financing', 'Financing', '💰', owed > 0 ? money(owed) : '');
    }

    const size = teamSize(p.value, team.value);
    const need = supportNeed(p.value, team.value);
    // One icon for the team: its headcount and its skill are chosen in the inspector.
    const skill = skillOf(p.value, team.value);
    const training = trainingLeft(p.value, team.value);
    out.push({
        key: 'team',
        name: 'Team',
        group: 'Human resources',
        tiles: [
            {
                key: 'team',
                icon: '👥',
                badge: size < need ? `${size}/${need}` : `${size}`,
                state: training ? 'building' : 'info',
                progress: training
                    ? 1 - training / Math.max(1, SKILLS[Math.min(TOP_SKILL, skill + 1)].trainingMonths)
                    : 0
            }
        ]
    });

    return out;
});

/** Lanes under their headings, in the order the headings first appear. */
const groups = computed(() => {
    const order: string[] = [];
    for (const l of lanes.value) if (!order.includes(l.group)) order.push(l.group);
    return order.map((title) => ({ title, lanes: lanes.value.filter((l) => l.group === title) }));
});

/** Consultants covering for this screen's team, if it is too small for what it has built. */
const cover = computed(() => consultants(p.value, team.value));
const selected = ref('');
/** Why the last tap could not be carried out, shown in the inspector. */
// Declared before the watcher below, which runs at once and may open a tile.
/** The level of a track the player chose to look at; -1 shows the one they are on. */
const level_ = ref(-1);
/** The sub-action of a main action the player chose to look at; empty shows the one under way, or the first. */
const part_ = ref('');
const note = ref('');
/** The player asked for another factory while the ones here are half empty, and is being asked if they are sure. */
/** The memo opened in an officer's pane: the rest show a title and the start of their text. */
const openMemo = ref<number | null>(null);
/** The running project whose cancellation is waiting for a second tap, by uid. */
const cancelling = ref<number | null>(null);
/** Where the crew dial has been moved to on the project on screen; null until it is touched. */
const crewPick = ref<number | null>(null);
watch(
    () => [selected.value, props.dept, props.finance],
    () => {
        openMemo.value = null;
        cancelling.value = null;
        crewPick.value = null;
    }
);
const doubting = ref(false);
watch(
    () => [props.dept, region.value, props.finance],
    () => {
        // An empty chief's seat is the first thing to deal with, so the shortlist opens by itself.
        selected.value = chief.value ? game.focus : 'officer';
        if (!chief.value && game.focus) pick(game.focus);
        // The next-gen screen opens on the generation you can build next.
        if (props.finance && chief.value && !game.focus) selected.value = 'financing';
        note.value = '';
        doubting.value = false;
    },
    { immediate: true }
);
// Sent here for one tile (from the warnings or the list of running actions) while the screen is already open.
watch(
    () => game.focus,
    (tile) => {
        if (tile) selected.value = tile;
    }
);
/**
 * What this department has running in the region on screen, for the strip in the title bar: what it
 * is and how long is left. Company-wide work and market entries are run from home, so they show there.
 */
const projects = computed(() =>
    p.value.active
        .filter((a) => {
            const def = INITIATIVE_BY_ID[a.defId];
            if (def.dept !== props.dept || seatOf(def.dept, def.id) !== seat.value) return false;
            const at = a.defId === 'entry' ? p.value.homeId : (a.countryId ?? p.value.homeId);
            return at === here.value;
        })
        .map((a) => {
            const def = INITIATIVE_BY_ID[a.defId];
            const eta = projectEta(p.value, a);
            const main = MAINS.find((m) => m.parts.some((x) => x.key === a.defId));
            const plant = a.defId === 'factory' || a.defId === 'line';
            const place = a.countryId && regions.value.length > 1 ? `${COUNTRY_BY_ID[a.countryId].code} · ` : '';
            return {
                uid: a.uid,
                icon: TRACK_ICONS[a.defId] ?? '•',
                // Audit's levels are things in their own right: show the one being built.
                name:
                    a.defId === 'audit'
                        ? (def.levels?.[timesCompleted(p.value, a.defId, a.countryId)]?.name ?? def.name)
                        : def.name,
                sub:
                    place +
                    (Number.isFinite(eta) ? `${eta} mo` : 'stalled') +
                    (a.pitch ? ` · 🏷 −${pct(a.pitch.discount)}` : ''),
                done: 1 - a.work / a.total,
                stalled: !Number.isFinite(eta),
                // Entering a market is run from the map, not from this screen.
                fixed: a.defId === 'entry',
                run: () => {
                    if (a.countryId && regions.value.some((r) => r.id === a.countryId)) game.deptRegion = a.countryId;
                    // After the region has changed, which resets what is open.
                    void nextTick(() => {
                        pick(main ? main.key : plant ? 'plant' : a.defId);
                        if (main || plant) part_.value = a.defId;
                    });
                }
            };
        })
);
/** A status bar opens its icon; the team bar goes straight to headcount, which is what it measures. */
function openMeter(key: string) {
    pick(key);
    if (key === 'team' && selected.value === 'team') part_.value = 'headcount';
}
function pick(key: string) {
    level_.value = -1;
    part_.value = '';
    // A meter or a warning can point at an icon that is hidden while the seat is empty.
    const shown = lanes.value.some((l) => l.tiles.some((t) => t.key === key));
    selected.value = shown || chief.value ? key : 'officer';
    note.value = '';
    doubting.value = false;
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
    const t = trackLevels(defId);
    const tile = { icon: levelIcon(defId, index), state: t.stateOf(index) };
    const level = def.levels![Math.min(index, def.levels!.length - 1)];
    const out = blank(tile?.icon ?? '•', defId === 'nextgen' ? def.name : `${def.name} · Level ${index + 1}`);
    out.name = defId === 'nextgen' ? `Generation ${index + 2}` : level.name;
    out.text = level.desc ? `${level.desc} ${def.desc}` : def.desc;
    const WORD: Record<TileState, string> = {
        owned: '✓ Owned',
        building: 'Under way',
        ready: 'Next',
        blocked: 'Next',
        upcoming: 'Later',
        info: ''
    };
    // A later level only appears once the one before it is finished. With a single level there is
    // nothing to choose between, so the row is left out (see below).
    out.levels = t.indices
        .filter((i) => i <= t.owned)
        .map((i) => ({
            icon: levelIcon(defId, i),
            badge: defId === 'nextgen' ? `G${i + 2}` : `${i + 1}`,
            label: WORD[t.stateOf(i)],
            state: t.stateOf(i),
            progress: t.stateOf(i) === 'building' && t.running ? 1 - t.running.work / t.running.total : 0,
            on: i === index,
            run: () => (level_.value = i)
        }));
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
    const RC = RULES.recall;
    if (defId === 'design')
        out.facts.push(`Each level makes a product recall ${pct(RC.cutPerDesignLevel)} less likely`);
    if (defId === 'nextgen') {
        const held = timesCompleted(p.value, 'design');
        out.facts.push(
            `Needs Product design level ${N.needsDesign}. Each design level held when it starts makes it ${pct(N.designSpeed)} quicker${held ? ` (${pct(N.designSpeed * held)} now)` : ''}`
        );
    }
    if (defId === 'design')
        out.facts.push(
            `The next generation needs level ${N.needsDesign}, and each level makes it ${pct(N.designSpeed)} quicker to build`
        );
    if (defId === 'nextgen')
        out.facts.push(`A recall is ${RC.launchMult} times likelier in the ${RC.launchMonths} months after a launch`);
    if ((N.tracks as readonly string[]).includes(defId))
        out.facts.push('Built for the current phone: starts again from zero when a new generation launches');
    else if (defId === 'ecosystem' || defId === 'os') out.facts.push('Carries over to every new generation');
    else if (defId === 'nextgen') {
        const back = modelSetbacks(p.value);
        if (back.length)
            out.facts.push(
                `At launch ${back.map((b) => `${b.def.name} falls to level ${b.to}`).join(' and ')}; re-fitting costs ${Math.round(N.refitCost * 100)}% of the usual price`
            );
    }
    if (tile.state === 'owned') out.status = '✓ Owned';
    else if (tile.state === 'building') {
        const a = p.value.active.find(
            (x) => x.defId === defId && x.countryId === (isRegionalTrack(def) ? w : undefined)
        );
        const by = a && !isCapex(a.defId) ? coveredBy(p.value, teamFor(p.value, a.defId, a.countryId)) : null;
        out.status = `In progress · ${a ? etaText(projectEta(p.value, a)) : '?'}${by ? ` · ${ROLES[by].title} working alone` : ''}`;
        if (a) {
            out.progress = progressOf(a);
            if (!isCapex(a.defId)) {
                runningDial(out, a);
                keepRunning(
                    out,
                    teamFor(p.value, a.defId, a.countryId),
                    a.defId === 'nextgen' ? 0 : supportNeedSoon(p.value, teamFor(p.value, a.defId, a.countryId))
                );
            }
            firmAction(out, a);
            cancelAction(out, a);
        }
    } else if (tile.state === 'upcoming')
        out.status = defId === 'nextgen' ? `Launch generation ${index + 1} first` : `Finish level ${index} first`;
    else {
        out.price = money(initiativeCost(p.value, defId, w));
        if (isRefit(p.value, defId))
            out.facts.unshift(
                `Re-fit for generation ${p.value.product.generation}: ${Math.round(N.refitCost * 100)}% of the usual cost and time`
            );
        out.needs = projectNeeds(out, defId, w);
        if (defId === 'ecosystem' || defId === 'nextgen') {
            const now = scrutinyPressure(game.state!, p.value, 'lawsuits');
            const then = scrutinyPressure(game.state!, withAction(defId), 'lawsuits');
            if (then !== now)
                out.facts.push(
                    `Law firms take notice: the lawsuits meter (Legal) would settle at ${then}, from ${now}`
                );
        }
        buyWithCrew(out, defId, w);
    }
    return out;
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
/** The company as it would be with more people on one team, recruiting paid for. */
function grown(key: string, people: number, patch: Partial<Company> = {}): Company {
    const c = toRaw(p.value);
    const cost = people ? hireCost(c, key, 1, people) : 0;
    const seat = teamSeat(key);
    return {
        ...c,
        staff: { ...c.staff, [key]: teamSize(c, key) + people },
        funds: { ...c.funds, [seat]: c.funds[seat] - cost },
        cash: c.cash - cost,
        ...patch
    };
}
/** Fewest people to hire for `crew(company)` to reach `want`. */
function hiresFor(key: string, want: number, crew: (c: Company) => number, patch: Partial<Company> = {}): number {
    const c = p.value;
    const short = Math.max(0, supportNeed(c, key) + onLoan(c, key) - teamSize(c, key));
    const most = short + want * (teamProjects(c, key).length + 1) + 1;
    for (let n = 0; n <= most; n++) if (crew(grown(key, n, patch)) >= want - 1e-9) return n;
    return most;
}
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

/**
 * The crew dial before a project is bought. It starts at the people the team can put on it today;
 * turned up, Buy hires exactly what is missing and starts the project in one go; turned down, the
 * project is kept to fewer people and the rest stay free.
 */
function buyWithCrew(out: Inspector, defId: InitiativeEffect, w: string | undefined) {
    const c = p.value;
    const key = teamFor(c, defId, w);
    const full = projectCrew(c, defId, w);
    const start = clamp(Math.ceil(crewWith(c, key, full) - 1e-9), 1, full);
    const crew = clamp(crewPick.value ?? start, 1, full);
    const hire = crew > start ? hiresFor(key, crew, (x) => crewWith(x, key, crew)) : 0;
    const then = grown(key, hire);
    const months = initiativeDuration(then, defId, w, crew);
    const planned = +actionPlan(c, defId, w).months.toFixed(1);
    const why = (hire ? hireBlocker(c, key, 1, hire) : null) ?? initiativeBlocker(then, defId, w) ?? '';
    out.why = why;
    if (full > 1 && c.officers[teamSeat(key)])
        out.dial = {
            min: 1,
            max: full,
            value: crew,
            note: hire
                ? `Hire ${hire}: ${money(hireCost(c, key, 1, hire))} + ${money(hire * salaryOf(c, key))}/mo`
                : crew < start
                  ? `${people(start - crew)} stay free for other work`
                  : crew >= full
                    ? 'Full speed with the people you have'
                    : 'The people you have free today',
            set: (n) => (crewPick.value = clamp(n, 1, full))
        };
    // The dial has been moved: the time on the bar is the time for this crew.
    if (crew !== start && Number.isFinite(months)) {
        out.status =
            months > Math.ceil(planned - 1e-9)
                ? `Takes ${months} mo with ${people(crew)} · ${planned} at full speed`
                : `Takes ${months} mo`;
        out.progress = { done: 0, stalled: months > Math.ceil(planned - 1e-9), label: `${months} mo` };
    }
    out.actions.push({
        label: hire ? `Hire ${hire} and buy` : 'Buy',
        sub: hire ? `${people(crew)} on it · ${months} mo` : undefined,
        primary: true,
        disabled: !!why || !playing.value,
        run: () => {
            if (hire && !cmd({ type: 'hire', team: key, people: hire })) return;
            cmd({ type: 'startInitiative', defId, countryId: w, crew: crew < full ? crew : undefined });
            crewPick.value = null;
        }
    });
    if (!hire && defId !== 'nextgen') keepRunning(out, key, supportNeed(c, key, levelsUnderWay(c, key) + 1));
}

/**
 * The crew dial on a running project. Turned up, it hires what the project is short of; turned
 * down, it releases people to the team: they stay on the payroll, free for other work.
 */
function runningDial(out: Inspector, a: ActiveInitiative) {
    const c = p.value;
    const key = teamFor(c, a.defId, a.countryId);
    if (a.people <= 1 || !c.officers[teamSeat(key)]) return;
    const now = crewFor(c, a);
    const cap = crewCap(a);
    const start = now >= cap - 1e-9 ? cap : clamp(Math.ceil(now - 1e-9), 1, cap);
    const crew = clamp(crewPick.value ?? start, 1, a.people);
    // The project as it would be with the dial's crew, for the time that gives.
    const active = c.active.map((x) => (x.uid === a.uid ? { ...x, crew } : x));
    const mine = active.find((x) => x.uid === a.uid)!;
    const hire = crew > start ? hiresFor(key, crew, (x) => crewFor(x, mine), { active }) : 0;
    const from = projectEta(c, a);
    const to = projectEta(grown(key, hire, { active }), mine);
    const time = Number.isFinite(from) ? `${from} → ${to} mo` : `${to} mo`;
    out.dial = {
        min: 1,
        max: a.people,
        value: crew,
        note:
            crew === start
                ? crew >= a.people
                    ? 'Full speed'
                    : `${people(crew)} on it · ${etaText(from)}`
                : hire
                  ? `${time} · hire ${hire}: ${money(hireCost(c, key, 1, hire))} + ${money(hire * salaryOf(c, key))}/mo`
                  : crew > start
                    ? `${time} · from the people free on the team`
                    : `${time} · ${people(start - crew)} go back to the team, still on the payroll`,
        set: (n) => (crewPick.value = clamp(n, 1, a.people))
    };
    if (crew === start) return;
    const blocker = hire ? hireBlocker(c, key, 1, hire) : null;
    out.actions.push({
        over: 'Crew',
        label: hire
            ? `Hire ${hire} · crew of ${crew}`
            : crew > start
              ? `Put ${people(crew)} on it`
              : `Release ${start - crew} to the team`,
        sub: blocker ?? time,
        primary: true,
        disabled: !playing.value || !!blocker,
        run: () => {
            if (hire && !cmd({ type: 'hire', team: key, people: hire })) return;
            cmd({ type: 'setCrew', uid: a.uid, crew });
            crewPick.value = null;
        }
    });
}

/** A hire button for the people a finished level will need to keep running, when the team is short of them. */
function keepRunning(out: Inspector, key: string, upkeepAfter: number) {
    const c = p.value;
    if (!c.officers[teamSeat(key)]) return;
    const want = Math.max(0, upkeepAfter - teamSize(c, key));
    if (want <= 0) return;
    const blocker = hireBlocker(c, key, 1, want);
    out.actions.push({
        over: 'Team',
        label: `Hire ${want} to keep it running`,
        sub: blocker ?? `${money(hireCost(c, key, 1, want))} + ${money(want * salaryOf(c, key))}/mo`,
        disabled: !playing.value || !!blocker,
        run: () => cmd({ type: 'hire', team: key, people: want })
    });
}

/** The plant as a main action: a picture of it, with factories, lines and shifts as the things to work on. */
function inspectPlant(): Inspector {
    const w = here.value;
    const m = p.value.markets[w];
    const part = part_.value;
    let out: Inspector;
    if (part === 'factory' || part === 'line') out = inspectBuild(part);
    else if (part === 'shifts') out = inspectShifts();
    else {
        out = blank(TRACK_ICONS.factory ?? '🏭', 'Operations');
        out.name = `${regionName.value} factory`;
        out.facts.push(
            'A factory holds production lines, each line makes phones, and every extra shift runs the lines for longer. Capacity is lines × shifts.'
        );
    }
    const open = (key: string) => {
        part_.value = key;
        level_.value = -1;
        doubting.value = false;
    };
    const build = (id: 'factory' | 'line'): Pick => {
        const a = p.value.active.find((x) => x.defId === id && x.countryId === w);
        return {
            icon: TRACK_ICONS[id] ?? '•',
            badge: id === 'factory' ? `${m.factories}` : `${m.lines}/${lineSlots(p.value, w)}`,
            label: id === 'factory' ? 'Factories' : 'Lines',
            state: a ? 'building' : initiativeBlocker(p.value, id, w) ? 'blocked' : 'ready',
            progress: a ? 1 - a.work / a.total : 0,
            on: part === id,
            run: () => open(id)
        };
    };
    // The picture stays through every view, so adding a line or a shift shows on it at once.
    out.plant = true;
    if (part) out.back = { label: '‹ Factory', run: () => open('') };
    else {
        // Lines and shifts are what you tune; another factory is the one big step, so it is the main button.
        const a = p.value.active.find((x) => x.defId === 'factory' && x.countryId === w);
        out.main = {
            label: a
                ? `Factory under construction · ${Math.round((1 - a.work / a.total) * 100)}%`
                : m.factories
                  ? 'Build another factory'
                  : 'Build a factory',
            run: () => open('factory')
        };
    }
    // Building a factory stands alone: no icons over it.
    if (part === 'factory') return out;
    out.parts = [
        build('line'),
        {
            icon: '👷',
            badge: `${m.shifts}`,
            label: 'Shifts',
            state: m.lines ? 'ready' : 'blocked',
            progress: 0,
            on: part === 'shifts',
            run: () => open('shifts')
        }
    ];
    out.heads = [{ title: `Factory · ${m.factories ? `${m.factories} here` : 'none yet'}`, span: 2 }];
    return out;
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
        if (factoriesComing(p.value, w))
            out.facts.push('A line ordered for the factory under construction opens when the factory does');
    }
    const a = p.value.active.find((x) => x.defId === defId && x.countryId === w);
    if (a) {
        const waits = defId === 'line' && a.work <= 0;
        out.status = waits ? 'Ready · opens when the factory does' : `Building · ${etaText(projectEta(p.value, a))}`;
        out.progress = progressOf(a);
        if (!waits) firmAction(out, a);
        if (!waits) cancelAction(out, a);
        return out;
    }
    out.price = money(initiativeCost(p.value, defId, w));
    out.facts.unshift(`${initiativeDuration(p.value, defId, w)} mo to build`);
    out.facts.push('Paid from cash in the bank, not from the Operations fund');
    out.why = initiativeBlocker(p.value, defId, w) ?? '';
    const start = () => {
        doubting.value = false;
        return cmd({ type: 'startInitiative', defId, countryId: w });
    };
    // Another factory while the ones here are half empty or more: lines are the cheaper way to grow.
    const slots = lineSlots(p.value, w);
    const empty = lineRoom(p.value, w);
    const roomy = defId === 'factory' && m.factories > 0 && empty >= slots * F.factory.spareWarning;
    if (roomy && doubting.value && !out.why) {
        const line = initiativeCost(p.value, 'line', w);
        const lineWhy = initiativeBlocker(p.value, 'line', w);
        out.status = `⚠ Are you sure? Your ${m.factories === 1 ? 'factory' : 'factories'} here ${m.factories === 1 ? 'has' : 'have'} room for ${empty} more ${empty === 1 ? 'line' : 'lines'}.`;
        out.facts.unshift(
            `A line costs ${money(line)} and adds ${num(lineOutput(p.value, w))} phones per shift; this factory costs ${out.price} for ${F.factory.includedLines} lines, plus ${money(F.factory.upkeepPerMonth)}/mo upkeep`
        );
        out.actions.push({
            label: 'Add a line instead',
            sub: lineWhy ?? money(line),
            primary: true,
            disabled: !!lineWhy || !playing.value,
            run: () => {
                doubting.value = false;
                part_.value = 'line';
            }
        });
        out.actions.push({ label: 'Build the factory anyway', disabled: !playing.value, run: start });
        out.actions.push({ label: 'Cancel', run: () => (doubting.value = false) });
        return out;
    }
    out.actions.push({
        label: defId === 'factory' ? 'Build factory' : 'Add line',
        primary: true,
        disabled: !!out.why || !playing.value,
        run: roomy ? () => (doubting.value = true) : start
    });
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
/**
 * Stopping a running project: the share of its price not yet worked comes back, the rest is lost.
 * It takes two taps, with the loss spelled out on the second.
 */
function cancelAction(out: Inspector, a: ActiveInitiative) {
    const back = cancelRefund(a);
    if (cancelling.value !== a.uid) {
        out.actions.push({
            label: 'Cancel project',
            sub: `Get back ${money(back)} of ${money(a.cost)}`,
            disabled: !playing.value,
            run: () => (cancelling.value = a.uid)
        });
        return;
    }
    out.actions.push({
        over: `Loses the ${money(a.cost - back)} already spent`,
        label: 'Yes, cancel it',
        sub: `${money(back)} comes back`,
        primary: true,
        disabled: !playing.value,
        run: () => {
            cancelling.value = null;
            cmd({ type: 'cancelInitiative', uid: a.uid });
        }
    });
    out.actions.push({ label: 'Keep going', run: () => (cancelling.value = null) });
}

/** A running action can be handed to a consulting firm once, to finish sooner for a one-off fee. */
function firmAction(out: Inspector, a: ActiveInitiative) {
    const firm = firmName(p.value, a);
    if (a.firm) {
        out.facts.push(`🏢 ${firmName(p.value, a)} is on this`);
        return;
    }
    // Firms are only offered on the long jobs: on anything shorter the button would be noise.
    if (isCapex(a.defId) || !(projectEta(p.value, a) > RULES.firm.minMonths)) return;
    // A firm works on one action at a time and takes a break between jobs.
    const busy = firmBusy(p.value, a);
    if (busy && !isCapex(a.defId)) {
        out.actions.push({
            over: 'Consulting firm',
            label: `Bring in ${firm}`,
            sub: busy.replace(`${firm} is `, ''),
            disabled: true,
            run: () => {}
        });
        return;
    }
    const offer = firmOffer(p.value, a);
    if (!offer) {
        // The option is always shown on a running project, so it is clear when a firm cannot help and why.
        const why = isCapex(a.defId)
            ? 'A firm cannot speed up construction'
            : !Number.isFinite(projectEta(p.value, a))
              ? `${firm} works alongside your team: hire people first`
              : `Too close to finishing for ${firm} to help`;
        out.actions.push({
            over: 'Consulting firm',
            label: `Bring in ${firm}`,
            sub: why,
            disabled: true,
            run: () => {}
        });
        return;
    }
    const blocker = firmBlocker(p.value, a);
    const R = RULES.recall;
    if (a.pitch)
        out.facts.push(
            `🏷 ${firm} has time to spare: ${pct(a.pitch.discount)} off for ${a.pitch.left} more ${a.pitch.left === 1 ? 'month' : 'months'}`
        );
    out.facts.push(
        `${firm} can finish this in ${offer.to} mo instead of ${offer.from}, for a one-off fee from this fund` +
            (a.defId === 'nextgen'
                ? `. A rushed launch makes a recall ${R.rushedMult} times likelier for its first ${R.launchMonths} months`
                : '')
    );
    out.actions.push({
        over: 'Consulting firm',
        label: `Bring in ${firm}`,
        sub: `${offer.from} → ${offer.to} mo · ${money(offer.fee)}${offer.discount ? ` · ${pct(offer.discount)} off` : ''}`,
        primary: !!offer.discount,
        disabled: !playing.value,
        run: () => {
            note.value = blocker ?? '';
            if (!blocker) cmd({ type: 'hireFirm', uid: a.uid });
        }
    });
}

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
 * What a project asks of the team that would build it. How long it takes with the people there are
 * goes on the project's progress bar; the tiles are the crew for full speed, the skill the level needs, and the people it takes to keep
 * running afterwards. Hiring and training are done from Team, which the tiles open.
 */
function projectNeeds(into: Inspector, defId: InitiativeEffect, w: string | undefined): Need[] {
    const plan = actionPlan(p.value, defId, w);
    const key = teamFor(p.value, defId, w);
    const size = teamSize(p.value, key);
    const full = projectCrew(p.value, defId, w);
    const sharing = teamProjects(p.value, key).length + 1;
    const months = initiativeDuration(p.value, defId, w);
    const planned = +plan.months.toFixed(1);
    // Months are whole: slower only when it takes more of them than the plan rounds up to.
    const slow = months > Math.ceil(plan.months - 1e-9);
    const skill = skillOf(p.value, key);
    const saved = skillSaving(p.value, key, plan.skill);
    // The tiles open Team only when this screen's team is the one doing the work.
    const toTeam = (part: string) =>
        key === team.value
            ? () => {
                  pick('team');
                  if (selected.value === 'team') part_.value = part;
              }
            : undefined;
    // What the project would get: an equal share of the people not busy keeping things running.
    const got = crewWith(p.value, key, full);
    // With nobody free the chief does it alone: said in words, so the long wait has a reason on screen.
    const solo = coveredBy(p.value, key);
    const alone = solo ? `your ${ROLES[solo].title} working alone` : '';
    const busy = Math.min(size, supportNeed(p.value, key));
    // At most ten figures: a bigger crew is drawn to scale.
    const shown = Math.min(10, full);
    // Time is the project's own progress bar, shown empty before it is bought: the same bar that fills once it runs.
    into.status = !Number.isFinite(months)
        ? `${size > 0 ? 'Nobody free' : 'No team'} to build it · ${planned} mo at full speed`
        : slow
          ? `Takes ${months} mo with ${alone || 'this team'} · ${planned} at full speed`
          : `Takes ${months} mo`;
    into.progress = {
        done: 0,
        stalled: !Number.isFinite(months) || slow,
        label: Number.isFinite(months) ? `${months} mo` : '—'
    };
    const out: Need[] = [
        {
            icon: '👥',
            label: 'People',
            value: `${+got.toFixed(1)} of ${full}`,
            sub:
                got >= full
                    ? 'full speed'
                    : solo
                      ? `${ROLES[solo].title} alone`
                      : busy > 0
                        ? `${busy} assigned`
                        : sharing > 1
                          ? `${sharing} projects share`
                          : 'for full speed',
            tone: got <= 0 ? 'bad' : got < full ? 'warn' : '',
            dots: { total: shown, on: Math.round(Math.min(1, got / full) * shown) },
            run: toTeam('headcount')
        },
        {
            icon: '🎓',
            label: 'Skill',
            value: skillName(plan.skill),
            sub:
                skill < plan.skill
                    ? `team is ${skillName(skill)}`
                    : saved && !isCapex(defId)
                      ? `${pct(saved)} sooner`
                      : '',
            tone: skill < plan.skill ? 'bad' : '',
            dots: { total: TOP_SKILL + 1, on: plan.skill + 1 },
            run: toTeam('skill')
        }
    ];
    // What keeping this level running will ask of the team, on top of what it holds and is building.
    if (defId !== 'nextgen') {
        const before = supportNeedSoon(p.value, key);
        const after = supportNeed(p.value, key, levelsUnderWay(p.value, key) + 1);
        out.push({
            icon: '🧰',
            label: 'Assigned after',
            value: `${before} → ${after} ${after === 1 ? 'person' : 'people'}`,
            sub: after > size ? `${after - size} short` : `${size - after} still free`,
            tone: after > size ? 'warn' : '',
            run: toTeam('headcount')
        });
    }
    return out;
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
        'What the team has built needs people to keep it running, more of them as sales here grow. Whoever is left over builds: the more of them, the sooner a project is done.';
    out.facts.push(
        levels
            ? `${levels} ${levels === 1 ? 'level' : 'levels'} built: needs ${need} ${need === 1 ? 'person' : 'people'} to keep running`
            : 'Nothing built yet, so nobody is needed to keep it running'
    );
    out.facts.push(running ? `${running} ${running === 1 ? 'project' : 'projects'} running` : 'No projects running');
    out.facts.push(`Payroll ${money(teamPayroll(p.value, key))}/mo`);
    if (size < need)
        out.status = `Short by ${need - size}: consultants are covering at ${money(consultantCost(p.value, key))}/mo`;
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
        out.text = `Hire a ${r.title} to open ${r.dept}. ${seat.value === 'governance' ? 'Audit cannot be started until you do.' : 'Nothing new can be started here, and nobody hired, until you do.'} Each candidate brings one strength; stronger people cost more.`;
        out.why = note.value;
        (p.value.candidates[seat.value] ?? []).forEach((c, index) => {
            const blocker = hireOfficerBlocker(p.value, seat.value, index);
            out.actions.push({
                avatar: c.name,
                label: `${c.name} · ${RULES.officers.tiers[c.tier].name}`,
                sub: `${TRAITS[c.trait].name}: ${TRAITS[c.trait].effect(c.strength).toLowerCase()} · ${money(salaryAt(p.value, c.rate, 'market'))}/mo + ${money(signingFee(p.value, c))} to sign`,
                disabled: !playing.value,
                run: () => {
                    note.value = blocker ?? '';
                    if (!blocker) cmd({ type: 'hireOfficer', dept: seat.value, index });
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
    out.facts.push(
        `Salary ${money(salaryAt(p.value, o.rate, o.pay))}/mo, from the ${FUNDS.find((x) => x.id === seat.value)!.name} fund`
    );
    out.facts.push(`Loyalty: ${mood.name} (${Math.round(o.loyalty)} of 100)`);
    for (const f of loyaltyFactors(game.state!, p.value, seat.value))
        out.facts.push(`${f.label}: ${signed(f.value)} a month`);
    if (mood.tone === 'warn' || mood.tone === 'bad')
        out.status = `${mood.name}: a rival may make them an offer. Paying above market wins loyalty back.`;
    // Every memo of theirs still on file: a year's memos are cleared when its books close.
    out.memos = [...game.state!.log]
        .reverse()
        .filter((e) => e.cat === 'memo' && e.from?.startsWith(`${o.name},`))
        .map((e) => ({ title: e.title, text: e.text, when: dateLabel(e.month), rows: e.rows }));
    out.why = 'Pay follows the market for a company your size, so it rises as you grow.';
    out.choices = PAY_LEVELS.map((l) => ({
        label: l.name,
        sub: `${money(salaryAt(p.value, o.rate, l.id))}/mo`,
        on: o.pay === l.id,
        run: () => cmd({ type: 'setOfficerPay', dept: seat.value, pay: l.id })
    }));
    return out;
}

/** The team as a main action: a picture of it, with Headcount and Skill as the two things to work on. */
function inspectTeamMain(): Inspector {
    const key = team.value;
    const size = teamSize(p.value, key);
    const need = supportNeed(p.value, key);
    const skill = skillOf(p.value, key);
    const training = trainingLeft(p.value, key);
    let out: Inspector;
    if (part_.value === 'headcount') out = inspectTeam();
    else if (part_.value === 'skill') out = inspectSkill();
    else {
        out = blank('👥', role.value.dept);
        out.name = `${regionName.value} team`;
        const s = teamSplit(p.value, key);
        const ahead = supportNeedAhead(p.value, key);
        out.plan = {
            ...s,
            ahead: ahead > s.upkeep ? ahead : 0,
            projects: teamProjects(p.value, key).map((a) => {
                const eta = projectEta(p.value, a);
                return {
                    name: INITIATIVE_BY_ID[a.defId].name,
                    people: coveredBy(p.value, key)
                        ? `${ROLES[coveredBy(p.value, key)!].title} alone`
                        : `${+crewFor(p.value, a).toFixed(1)} of ${a.people}`,
                    eta: Number.isFinite(eta) ? `${eta} mo` : 'stalled',
                    stalled: !Number.isFinite(eta)
                };
            })
        };
        out.facts.push(
            `People keep what is built running first; whoever is left builds. Skill decides which levels the team can build, and each step above what a level needs builds it ${pct(RULES.staff.skillSpeed)} sooner.`
        );
    }
    const open = (part: string) => {
        part_.value = part;
        level_.value = -1;
    };
    out.parts = [
        {
            icon: '👥',
            badge: size < need ? `${size}/${need}` : `${size}`,
            label: 'Headcount',
            state: 'info',
            progress: 0,
            on: part_.value === 'headcount',
            run: () => open('headcount')
        },
        {
            icon: '🎓',
            badge: '★'.repeat(skill + 1),
            label: 'Skill',
            state: training ? 'building' : 'info',
            progress: training ? 1 - training / Math.max(1, SKILLS[Math.min(TOP_SKILL, skill + 1)].trainingMonths) : 0,
            on: part_.value === 'skill',
            run: () => open('skill')
        }
    ];
    // The picture stays through headcount and skill, so a hire or a training shows on it at once.
    out.team = true;
    if (part_.value) out.back = { label: '‹ Team', run: () => open('') };
    out.heads = [{ title: 'Team', span: 2 }];
    return out;
}

function inspectSkill(): Inspector {
    const key = team.value;
    const skill = skillOf(p.value, key);
    const out = blank('🎓', `${regionName.value} team skill`);
    out.name = `${'★'.repeat(skill + 1)} ${teamTitle(key, skill)}`;
    out.text = `Skill decides which levels this team can build: ${SKILLS.map((k, i) => `${k.name} level ${i + 1}`).join(', ')}. Each step above what a level needs builds it ${pct(RULES.staff.skillSpeed)} sooner.`;
    out.facts.push(`${money(salaryOf(p.value, key))} per person a month`);
    const left = trainingLeft(p.value, key);
    const next = skill < TOP_SKILL ? SKILLS[skill + 1] : null;
    const course = next ? programmeFor(key, skill + 1) : null;
    if (course) out.facts.push(`Next: ${course.course}. ${course.about} Graduates are ${course.title} (${next!.name})`);
    if (left && next) {
        out.status = `${course!.course} · ${left} mo left`;
        out.progress = { done: 1 - left / Math.max(1, next.trainingMonths), stalled: false };
    } else if (!next) out.status = '✓ Top skill';
    else {
        out.price = money(trainCost(p.value, key));
        out.facts.unshift(`${next.trainingMonths} mo · then ${money(next.salaryPerMonth)} per person a month`);
        out.why = trainBlocker(p.value, key) ?? '';
        out.actions.push({
            label: `Enrol: ${course!.course}`,
            sub: `to ${next.name}`,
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

/** Where each month's gross margin goes: every department's share and what its fund holds now. */
function inspectBudgets(): Inspector {
    const out = blank('🧮', 'Budgets');
    const kept = 1 - FUNDS.reduce((sum, f) => sum + p.value.budgetShare[f.id], 0);
    out.name = `${pct(Math.max(0, kept))} of margin kept as cash`;
    out.text =
        'Each month a share of gross margin goes into every department fund, and a department spends only from its own. Change the shares, or move cash into or out of a fund, at any time.';
    for (const f of FUNDS)
        out.facts.push(
            `${f.icon} ${f.name}: ${pct(p.value.budgetShare[f.id])} · ${money(p.value.funds[f.id])} in the fund`
        );
    out.actions.push({
        label: 'Adjust budgets',
        primary: true,
        disabled: !playing.value,
        run: () => {
            game.budgetBack = 'finance';
            game.panel = 'budget';
        }
    });
    return out;
}

/** The three ways to raise money, behind one icon: pick one to see its terms and act on it. */
function inspectFinancing(): Inspector {
    const owedLong = termDebt(p.value);
    let out: Inspector;
    if (part_.value === 'treasury') out = inspectTreasury();
    else if (part_.value === 'termloan') out = inspectTermLoans();
    else if (part_.value === 'equity') out = inspectEquity();
    else {
        out = blank('💰', 'Financing');
        out.name = `Owed ${money(p.value.debt + owedLong)}`;
        out.text =
            'Three ways to raise money. The credit line is short-term and flexible; a term loan is a fixed sum repaid monthly; selling shares brings cash you never repay, for a smaller piece of the company.';
        out.facts.push(
            `💳 Credit line: ${money(p.value.debt)} drawn of ${money(creditLimit(p.value))}`,
            `🏦 Term loans: ${money(owedLong)} owed of ${money(termLimit(p.value))}`,
            `Cash ${money(p.value.cash)}`
        );
    }
    const open = (part: string) => {
        part_.value = part;
        level_.value = -1;
        note.value = '';
    };
    const pickOf = (key: string, icon: string, label: string, badge: string) => ({
        icon,
        badge,
        label,
        state: 'info' as TileState,
        progress: 0,
        on: part_.value === key,
        run: () => open(key)
    });
    out.parts = [
        pickOf('treasury', '💳', 'Credit line', p.value.debt > 0 ? money(p.value.debt) : ''),
        pickOf('termloan', '🏦', 'Term loans', owedLong > 0 ? money(owedLong) : ''),
        pickOf('equity', '📈', 'Sell shares', '')
    ];
    if (part_.value) out.back = { label: '‹ Financing', run: () => open('') };
    out.heads = [{ title: 'Financing', span: 3 }];
    return out;
}

function inspectTreasury(): Inspector {
    const limit = creditLimit(p.value);
    const out = blank('💳', 'Credit line');
    out.name = `Drawn ${money(p.value.debt)} of ${money(limit)}`;
    const month = game.state!.month;
    out.text = `Short-term money at ${pct(annualInterestRate(p.value, month), 1)} a year: draw it and pay it back whenever you like. A month that ends with no cash draws on it automatically. The limit grows with revenue; the rate falls with Compliance, Audit and years in business.`;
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

function inspectTermLoans(): Inspector {
    const T = RULES.financing.term;
    const month = game.state!.month;
    const owed = termDebt(p.value);
    const limit = termLimit(p.value);
    const out = blank('🏦', 'Term loans');
    out.name = `Owed ${money(owed)} of ${money(limit)}`;
    out.text = `Long-term money at ${pct(termRate(p.value, month), 1)} a year, ${Math.round(T.rateDiscount * 100)} points below the credit line and fixed for the life of the loan. Repaid in equal monthly parts over ${T.years} years. It cannot be paid off early, so the payments are a commitment.`;
    const loans = p.value.termLoans ?? [];
    const due = loans.reduce(
        (sum, l) => sum + Math.min(l.payment, l.principal) + Math.round((l.principal * l.rate) / 12),
        0
    );
    if (loans.length)
        out.facts.push(
            `${loans.length} ${loans.length === 1 ? 'loan' : 'loans'} · ${money(due)}/mo in repayments and interest`
        );
    for (const l of loans) out.facts.push(`${money(l.principal)} left at ${pct(l.rate, 1)} · ${l.left} mo to go`);
    out.facts.push(`Cash ${money(p.value.cash)}`);
    for (const amount of [RULES.loanStep, RULES.loanStep * 5]) {
        const why = termLoanBlocker(p.value, amount);
        if (amount > RULES.loanStep && why) continue;
        out.why = out.why || (why ?? '');
        out.actions.push({
            label: `Borrow ${money(amount)} for ${T.years} years`,
            sub: `${money(termPayment(p.value, month, amount))}/mo to start, falling as it is repaid`,
            primary: amount === RULES.loanStep,
            disabled: !!why || !playing.value,
            run: () => cmd({ type: 'termLoan', amount })
        });
    }
    return out;
}

function inspectEquity(): Inspector {
    const E = RULES.financing.equity;
    const s = game.state!;
    const out = blank('📈', s.stock.public ? 'Follow-on offering' : 'Private funding round');
    out.name = `${(s.stock.shares / 1e6).toFixed(1)}M shares at $${s.stock.price.toFixed(2)}`;
    out.text = `Sell new shares to ${s.stock.public ? 'the market' : 'private investors'} at ${Math.round(E.discount * 100)}% below the current price. The money is yours to keep: no interest and nothing to repay. But every existing share becomes a smaller part of the company, which pulls the share price down, and the board dislikes being diluted.`;
    out.facts.push(`Company valued at ${money(s.stock.price * s.stock.shares)}`);
    out.facts.push(`One round every ${E.gapMonths} months`);
    out.facts.push(`Board confidence −${E.boardPerTenth} for each 10% sold`);
    out.facts.push('Dividends and the stock-exchange listing are on the dashboard');
    for (const size of E.sizes) {
        const why = equityBlocker(s, size);
        out.why = out.why || (why ?? '');
        const offer = equityOffer(s, size);
        out.actions.push({
            label: `Sell ${Math.round(size * 100)}% more shares for ${money(offer.proceeds)}`,
            sub: `${(offer.shares / 1e6).toFixed(2)}M shares at $${offer.price.toFixed(2)}`,
            disabled: !!why || !playing.value,
            run: () => cmd({ type: 'raiseEquity', size })
        });
    }
    return out;
}

/** A case on the docket: settle it or send it to court. */
function inspectClaim(uid: number): Inspector {
    const c = (p.value.claims ?? []).find((x) => x.uid === uid);
    if (!c) return blank('⚖️', props.finance ? 'Finding closed' : 'Case closed');
    const kind = SCRUTINY_KINDS.find((k) => k.id === c.kind)!;
    const S = RULES.scrutiny;
    const odds = Math.round(fightOdds(p.value, c.kind, c.countryId) * 100);
    const out = blank(kind.icon, kind.name);
    out.name = c.title;
    out.text = c.text;
    out.facts.push(`Settle: pay ${money(c.amount)} now and it is over`);
    out.facts.push(
        `Contest: ${odds}% chance. The ruling comes in ${S.caseMonths} months; winning costs nothing and eases scrutiny by ${S.fightSwing}, losing costs ${money(lossBill(c.amount))} and raises it by ${S.fightSwing}`
    );
    out.facts.push(`Each ${kind.track} level held when the ruling comes improves the odds`);
    out.status = `Answer within ${c.left} mo, or ${props.finance ? 'Finance settles' : 'your lawyers settle'} it`;
    out.why = note.value;
    const answer = (settle: boolean) => () => {
        pick('');
        cmd({ type: 'answerClaim', uid, settle });
    };
    out.actions.push({ label: c.fight, sub: `${odds}% chance`, disabled: !playing.value, run: answer(false) });
    out.actions.push({
        label: c.settle,
        sub: money(c.amount),
        primary: true,
        disabled: !playing.value,
        run: answer(true)
    });
    return out;
}

/** A case in court: nothing to do but wait, and build the track that improves the odds. */
function inspectCase(index: number): Inspector {
    const c = p.value.cases[index];
    if (!c) return blank('🏛️', props.finance ? 'Finding closed' : 'Case closed');
    const kind = SCRUTINY_KINDS.find((k) => k.id === c.kind)!;
    const odds = Math.round(fightOdds(p.value, c.kind, c.countryId) * 100);
    const out = blank('🏛️', props.finance ? 'Under dispute' : 'In court');
    out.name = c.title;
    out.text = props.finance
        ? 'You are disputing this audit finding. The ruling is decided at the odds you have when it comes.'
        : 'You are contesting this case. The ruling is decided at the odds you have when it comes.';
    out.facts.push(`${odds}% chance of winning as things stand; each ${kind.track} level adds to it`);
    out.facts.push(`Losing would cost ${money(lossBill(c.amount))}`);
    out.status = c.left > 0 ? `Ruling in ${c.left} mo` : 'Ruling due';
    out.progress = { done: 1 - c.left / c.total, stalled: false };
    return out;
}

function inspectRivals(): Inspector {
    const out = blank('📊', 'Competitor analysis');
    const behind = p.value.genBehind;
    const mine = appealOf(p.value);
    out.name = `Yours: generation ${p.value.product.generation}, appeal ${mine.toFixed(0)}`;
    out.text = `Your phone is ${Math.round(p.value.product.ageMonths)} months old (${lifecyclePhase(p.value.product.ageMonths)}). Appeal fades with age until the next generation.`;
    const N = RULES.newModel;
    const rate = agingRate(p.value);
    if (rate < 1) out.facts.push(`Aging ${pct(1 - rate)} more slowly than normal right now`);
    const risk = recallRisk(p.value);
    out.facts.push(
        `Recall risk: ${risk.mult === 1 ? 'normal' : `${risk.mult.toFixed(risk.mult < 1 ? 2 : 1).replace(/\.0$/, '')} times normal`}${risk.reasons.length ? ` (${risk.reasons.join('; ')})` : ''}`
    );
    out.facts.push(
        behind
            ? `${behind} ${behind === 1 ? 'generation' : 'generations'} behind the newest phone on sale: appeal −${datedPenalty(behind)}`
            : `Being behind the newest phone on sale costs ${N.behindAppeal} appeal a generation, up to ${N.behindMax}`
    );
    // Every phone on sale, best first, with yours among them.
    out.rows = game
        .state!.companies.filter((c) => !c.bankrupt)
        .map((c) => ({
            name: c.isPlayer ? 'You' : c.name,
            gen: c.product.generation,
            appeal: Math.round(appealOf(c)),
            me: c.isPlayer
        }))
        .sort((x, y) => y.appeal - x.appeal)
        .map((c) => ({ name: c.name, value: `G${c.gen} · appeal ${c.appeal}`, me: c.me }));
    return out;
}

/** The department's badge, shown on the bottom bar: something earned by what has been built, not bought. */
interface Badge {
    icon: string;
    name: string;
    on: boolean;
    /** What tapping it opens. */
    key: string;
    /** The small line over the name. */
    label: string;
}
const CLASS_ICONS = ['🥉', '🥈', '🥇'];
function badgeFor(c: Company): Badge | null {
    if (props.dept === 'product') {
        const k = phoneClass(c);
        return {
            icon: CLASS_ICONS[k],
            name: RULES.tracks.phoneClass.names[k],
            on: k > 0,
            key: 'class',
            label: 'Phone class'
        };
    }
    const combo = props.finance ? undefined : COMBOS.find((x) => x.dept === props.dept);
    if (!combo) return null;
    const on = hasCombo(c, combo.id, where.value);
    return {
        icon: on ? '⭐' : '☆',
        name: combo.name,
        on,
        key: `combo:${combo.id}`,
        label: on ? 'Badge' : 'Badge · not yet'
    };
}
const badge = computed(() => (chief.value ? badgeFor(p.value) : null));
/** The badge as the action in hand would leave it, when that is different. */
const badgeAfter = computed(() => {
    if (!badge.value || !inHand.value) return null;
    const after = badgeFor(withAction(inHand.value));
    return after && (after.name !== badge.value.name || after.on !== badge.value.on) ? after : null;
});

/** The phone's class: the three classes, what each needs and what it lets you charge. */
function inspectClass(): Inspector {
    const K = RULES.tracks.phoneClass;
    const now = phoneClass(p.value);
    const built = timesCompleted(p.value, 'design') + timesCompleted(p.value, 'performance');
    const out = blank(CLASS_ICONS[now], 'Phone class');
    out.name = K.names[now];
    out.text = `The class of the phone you sell, from its Design and Performance levels added together (now ${built}). A better class holds a higher price: buyers accept paying more before they turn away.`;
    out.rows = K.names.map((name, i) => ({
        name: `${CLASS_ICONS[i]} ${name}`,
        value: `${K.needs[i] ? `${K.needs[i]} levels` : 'from the start'} · ${K.tolerance[i] ? `prices +${pct(K.tolerance[i])}` : 'no bonus'}`,
        me: i === now
    }));
    out.facts.push(
        'A new generation starts Design and Performance again from zero, so the class falls back to Essential at launch until they are re-fitted'
    );
    if (now < K.names.length - 1)
        out.status = `${K.needs[now + 1] - built} more ${K.needs[now + 1] - built === 1 ? 'level' : 'levels'} for ${K.names[now + 1]}`;
    else out.status = '✓ Top class';
    return out;
}

function inspectCombo(id: string): Inspector {
    const c = COMBOS.find((x) => x.id === id)!;
    const on = hasCombo(p.value, c.id, where.value);
    const out = blank(on ? '⭐' : '☆', 'Badge');
    out.name = c.name;
    out.text = c.desc;
    out.status = on ? '✓ Active' : `Needs ${c.needs.map(([t, l]) => `${INITIATIVE_BY_ID[t].name} ${l}`).join(' + ')}`;
    return out;
}

/** Money is what stands in the way: the department's fund, or the cash in the bank. */
const MONEY = /^(Over budget|Not enough cash)/;
/**
 * Whatever is being looked at, a department that is short of money does not go to the bank itself:
 * it meets with Finance, which holds both fixes (Budgets for a fund, Financing for cash).
 */
const inspector = computed<Inspector | null>(() => {
    const out = pane.value;
    if (!out || props.finance || !playing.value || !MONEY.test(out.why)) return out;
    const fund = out.why.startsWith('Over budget');
    // Say how much there is, so the gap is plain before the meeting.
    const why = out.why === 'Not enough cash' ? `Not enough cash: the bank holds ${money(p.value.cash)}` : out.why;
    const cfo = officerOf(p.value, 'governance');
    const name = role.value.dept;
    const meet: Action = {
        label: cfo ? 'Meet with Finance' : 'Hire a CFO',
        sub: !cfo
            ? 'Nobody in Finance to raise the money'
            : fund
              ? `Ask for more in the ${name} fund`
              : 'Ask how to raise the cash',
        primary: true,
        run: () =>
            game.meetFinance({
                text: `${name} · ${out.title === name ? out.name : out.title}${out.price ? ` (${out.price})` : ''}. ${why}.`,
                fund,
                back: { panel: props.dept, region: region.value, tile: selected.value, label: name }
            })
    };
    return { ...out, why, actions: [...out.actions.map((a) => ({ ...a, primary: false })), meet] };
});
const pane = computed<Inspector | null>(() => {
    const key = selected.value;
    if (key === 'class') return inspectClass();
    if (key.startsWith('combo:')) return inspectCombo(key.slice(6));
    if (!key || !lanes.value.some((l) => l.tiles.some((t) => t.key === key))) return null;
    if (key === 'plant') return inspectPlant();
    if (key === 'officer') return inspectOfficer();
    if (key === 'team') return inspectTeamMain();
    if (key === 'price') return inspectPrice();
    if (key === 'budgets') return inspectBudgets();
    if (key === 'financing') return inspectFinancing();
    if (key === 'rivals') return inspectRivals();
    if (key.startsWith('combo:')) return inspectCombo(key.slice(6));
    if (key.startsWith('claim:')) return inspectClaim(Number(key.slice(6)));
    if (key.startsWith('case:')) return inspectCase(Number(key.slice(5)));
    const track = (id: InitiativeEffect) => {
        const t = trackLevels(id);
        return inspectTrack(id, t.indices.includes(level_.value) ? level_.value : t.current);
    };
    const main = MAINS.find((m) => m.key === key);
    if (!main) return track(key as InitiativeEffect);
    // A main action opens on an overview (the phone itself); its sub-actions are the icons under it.
    const part = main.parts.find((x) => x.key === part_.value);
    let out: Inspector;
    if (!part) {
        out = blank(main.icon, 'Engineering');
        out.name = main.name;
        if (main.key === 'phone') {
            out.phone = true;
            // Under the cards, so the next generation stays in view without scrolling.
            out.facts.push(
                `Design and Performance are built for generation ${p.value.product.generation}. When the next generation launches, each starts again from zero and has to be re-fitted, at ${Math.round(RULES.newModel.refitCost * 100)}% of the usual price.`
            );
        } else {
            out.software = true;
            out.facts.push(
                'The software every one of your phones runs, and the apps built for it. The company keeps both across generations.'
            );
        }
    } else out = part.key === 'rivals' ? inspectRivals() : track(part.key);
    const open = (key: string) => {
        part_.value = key;
        level_.value = -1;
    };
    // Icons are for what is built into this phone. What replaces it is the one main button under the
    // handset, and the competition is an icon in the corner; both load their details only when tapped.
    const icons = main.parts.filter((x) => !x.next);
    if (icons.length < main.parts.length) {
        out.heads = [{ title: `This phone · G${p.value.product.generation}`, span: icons.length }];
        if (part) out.back = { label: '‹ Phone', run: () => open('') };
        else {
            const t = trackLevels('nextgen');
            const done = t.running ? ` · ${Math.round((1 - t.running.work / t.running.total) * 100)}%` : '';
            out.main = { label: `Next generation · G${t.owned + 2}${done}`, run: () => open('nextgen') };
        }
        if (part?.next) {
            // The next generation and the analysis stand alone: no icons over them.
            out.heads = undefined;
            out.levels = undefined;
            return out;
        }
        out.corner = { icon: '📊', label: 'Competitor analysis', run: () => open('rivals') };
    }
    out.parts = icons.map((x) => ({
        label: x.label,
        ...partStatus(x.key),
        on: x === part,
        run: () => open(x.key)
    }));
    return out;
});

// --- The status bar: the budget and the three things this department moves ---
interface Meter {
    label: string;
    value: string;
    fill: number;
    /** What the action in hand would make of it: shown muted, after an arrow. */
    after?: { value: string; fill: number };
    /** What projects already running will make of it: shown striped, as on its way. */
    going?: { value: string; fill: number };
    tone: '' | 'warn' | 'bad';
    /** A result, not a lever: shown as a status with this mark and no bar. */
    stat?: string;
    /** Tile the meter opens when tapped. */
    opens?: string;
}
/** People on this screen's team against the number its built levels need. */
const teamMeter = computed<Meter>(() => {
    const have = teamSize(p.value, team.value);
    const need = supportNeed(p.value, team.value);
    const going = cover.value;
    // Levels being built count from the day they are bought, so going over shows at once.
    const soon = supportNeedSoon(p.value, team.value);
    // Sales have grown faster than the team: the number needed is still climbing toward this.
    const ahead = supportNeedAhead(p.value, team.value, levelsUnderWay(p.value, team.value));
    if (!going && ahead > soon && have < ahead)
        return {
            label: 'Team capacity · sales growing',
            value: `${have} of ${soon} · ${ahead} soon`,
            fill: have ? Math.min(1, ahead / have) : 1,
            tone: have < soon ? 'bad' : 'warn',
            opens: 'team'
        };
    if (going)
        return {
            label: 'Team short',
            value: `${have} of ${need} · ${money(consultantCost(p.value, team.value))}/mo`,
            fill: 1,
            tone: 'bad',
            opens: 'team'
        };
    // Upkeep comes first; whoever is left builds; the rest are free for something new.
    const s = teamSplit(p.value, team.value);
    return {
        label: 'Team capacity',
        value: have ? `${have} ${have === 1 ? 'person' : 'people'} · ${s.free} free` : '0 people',
        fill: have ? Math.min(1, (s.upkeep + s.loan + s.building) / have) : 0,
        tone: have && s.free === 0 ? 'warn' : '',
        opens: 'team'
    };
});
/**
 * A team's people by what they are doing: keeping what is built running, building, or free. With
 * `extra`, as it would be with one more project of that full-speed crew started.
 */
function teamSplit(c: Company, key: string, extra = 0) {
    const have = teamSize(c, key);
    const upkeep = Math.min(have, supportNeed(c, key));
    // Everything the team is building, with the extra project started alongside when there is one.
    const crews = crewShares(c, key, extra ? [extra] : []).reduce((sum, n) => sum + n, 0);
    // People lent to a market that is opening are spoken for until it opens.
    const loan = Math.min(have - upkeep, onLoan(c, key));
    const building = Math.min(have - upkeep - loan, Math.round(crews * 10) / 10);
    return { have, upkeep, loan, building, free: Math.round((have - upkeep - loan - building) * 10) / 10 };
}
/** A phone's appeal in the player's home market: the phone itself, less being dated, plus Design and Performance. */
function appealOf(c: Company): number {
    return effectiveAppeal(c.product) - datedPenalty(c.genBehind) + trackAppeal(c, COUNTRY_BY_ID[p.value.homeId]);
}

/** The action in the inspector, if it is one that could be bought now: the next level of a track, a line or a factory. */
type InHand = InitiativeEffect | 'shift';
const inHand = computed<InHand | null>(() => {
    const key = selected.value;
    if (!chief.value || !key) return null;
    if (key === 'plant') {
        const part = part_.value;
        // Shifts are a setting, not a project: the preview is the next shift up.
        if (part === 'shifts') {
            const m = p.value.markets[here.value];
            return m.lines && m.shifts < RULES.supply.shifts.max ? 'shift' : null;
        }
        if (part !== 'factory' && part !== 'line') return null;
        if (part === 'line' && lineRoom(p.value, here.value) <= 0) return null;
        return p.value.active.some((a) => a.defId === part && a.countryId === where.value) ? null : part;
    }
    if (key === 'factory' || key === 'line')
        return p.value.active.some((a) => a.defId === key && a.countryId === where.value) ? null : key;
    const id = MAINS.some((m) => m.key === key) ? part_.value : key;
    const def = INITIATIVE_BY_ID[id as InitiativeEffect];
    if (!def?.levels) return null;
    const t = trackLevels(def.id);
    const viewing = t.indices.includes(level_.value) ? level_.value : t.current;
    return !t.running && viewing === t.owned && (t.endless || t.owned < t.count) ? def.id : null;
});

/** The company as it would be with the action in hand finished. */
function withAction(id: InHand, base: Company = p.value): Company {
    const q = structuredClone(toRaw(base));
    const w = here.value;
    const N = RULES.newModel;
    if (id === 'shift') q.markets[w].shifts += 1;
    else if (id === 'line') q.markets[w].lines += 1;
    else if (id === 'factory') {
        q.markets[w].factories += 1;
        q.markets[w].lines += RULES.supply.factory.includedLines;
    } else if (id === 'nextgen') {
        // The new phone's appeal is partly luck: this is the middle of the range.
        q.product = {
            generation: q.product.generation + 1,
            baseAppeal: Math.min(97, q.product.baseAppeal + 10),
            ageMonths: 0
        };
        q.genBehind = Math.max(0, q.genBehind - 1);
        q.completed.nextgen = (q.completed.nextgen ?? 0) + 1;
        for (const track of N.tracks) q.completed[track] = Math.max(0, (q.completed[track] ?? 0) - N.levelsLost);
    } else {
        if (id === 'design') q.product.ageMonths = refreshedAge(q.product.ageMonths);
        const k = isRegionalTrack(INITIATIVE_BY_ID[id]) ? `${id}@${where.value}` : id;
        q.completed[k] = (q.completed[k] ?? 0) + 1;
    }
    return q;
}

/** What it costs each month to be in this region: the office and sales network, and the factory's wages. */
function runningCost(c: Company): number {
    return countryRunningCost(here.value, c) + shiftWages(c, here.value);
}

type Effects = Record<string, { value: string; fill: number }>;
/**
 * What turning one company into another would do to each status bar, by the bar's label. Only bars
 * that would move. `ids` are the actions that make the difference; `id` is the one in hand, if any.
 */
function changes(from: Company, q: Company, ids: InHand[], id: InHand | null): Effects {
    const out: Effects = {};
    const w = here.value;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const set = (label: string, before: number, after: number, text: string, fill: number) => {
        if (Math.abs(after - before) > 1e-6) out[label] = { value: text, fill: clamp(fill) };
    };
    // The people a new project would take from the free ones.
    if (id && id !== 'shift' && id !== 'line' && id !== 'factory' && teamFor(p.value, id, where.value) === team.value) {
        const now = teamSplit(p.value, team.value);
        const then = teamSplit(p.value, team.value, projectCrew(p.value, id, where.value));
        if (then.free !== now.free)
            out[teamMeter.value.label] = {
                value: `${then.free} free`,
                fill: now.have ? Math.min(1, (then.upkeep + then.loan + then.building) / now.have) : 1
            };
    }
    if (props.dept === 'growth') {
        // Advertising and channels raise how far awareness and reach can climb, and how fast, not where they stand today.
        const m = p.value.markets[w];
        const both = (label: string, now: number, top0: number, top1: number, speed0: number, speed1: number) => {
            const parts: string[] = [];
            if (top1 !== top0) parts.push(`up to ${pct(top1)}`);
            if (speed1 !== speed0) parts.push(`${pct(speed1)} speed`);
            if (parts.length) out[label] = { value: parts.join(' · '), fill: clamp(top1 !== top0 ? top1 : now) };
        };
        both(
            'Awareness',
            m.awareness,
            awarenessCeiling(from, w),
            awarenessCeiling(q, w),
            awarenessSpeedMult(from, w),
            awarenessSpeedMult(q, w)
        );
        both(
            'Reach',
            m.reach,
            reachPlateau(from, w),
            reachPlateau(q, w),
            reachSpeedMult(from, w),
            reachSpeedMult(q, w)
        );
    } else if (props.dept === 'governance' && !props.finance) {
        // A scrutiny meter drifts toward its pressure: show where it would settle.
        for (const k of SCRUTINY_KINDS) {
            const then = scrutinyPressure(game.state!, q, k.id);
            if (then !== scrutinyPressure(game.state!, from, k.id))
                out[k.name] = { value: `settles at ${then}`, fill: clamp(then / 100) };
        }
    } else if (props.finance) {
        const month = game.state!.month;
        const credit = (c: Company) => `${money(creditLimit(c))} · ${pct(annualInterestRate(c, month), 1)}`;
        if (credit(q) !== credit(from))
            out['Credit'] = { value: `of ${credit(q)}`, fill: clamp(q.debt / Math.max(1, creditLimit(q))) };
        if (termLimit(q) !== termLimit(from))
            out['Loans'] = { value: `of ${money(termLimit(q))}`, fill: clamp(termDebt(q) / Math.max(1, termLimit(q))) };
    } else if (props.dept === 'product') {
        const a = appealOf(q);
        set('Appeal', appealOf(from), a, `${ids.includes('nextgen') ? '~' : ''}${a.toFixed(0)}`, a / 100);
        const age = Math.round(q.product.ageMonths);
        const T = RULES.tracks;
        // The operating system only slows a phone past two years: on a younger one, show what it will do then.
        const young = ids.includes('os') && q.product.ageMonths < T.osAgingFrom;
        const rate = young ? agingRate({ ...q, product: { ...q.product, ageMonths: T.osAgingFrom } }) : agingRate(q);
        const after = `${age} mo · ${pct(rate)}${young ? ' yr 2+' : ''}`;
        if (after !== `${Math.round(from.product.ageMonths)} mo · ${pct(agingRate(from))}`)
            // Only the part that changes, so the label keeps its room.
            out['Phone age'] = {
                value: age === Math.round(from.product.ageMonths) ? after.slice(after.indexOf('·') + 2) : after,
                fill: clamp(age / 48)
            };
        const pull = loyaltyMult(q, 12) - 1;
        set('Loyalty', loyaltyMult(from, 12) - 1, pull, `+${pct(pull)}`, pull / (T.loyalty * 3));
    } else if (props.dept === 'operations') {
        const m = p.value.markets[w];
        const c = regionCapacity(q, w);
        set('Capacity', regionCapacity(from, w), c, `${num(c)}/mo`, c ? m.produced / c : 0);
        const cost = regionUnitCost(game.state!, q, w);
        const now = regionUnitCost(game.state!, from, w);
        if (cost !== now) out['Unit cost'] = { value: `$${cost}`, fill: -1 };
        const run = runningCost(q);
        if (run !== runningCost(from)) out['Running cost'] = { value: `${money(run)}/mo`, fill: -1 };
    }
    return out;
}

/** Projects already running that this screen's bars will feel: the region's own and the company-wide. */
const underWay = computed(() => p.value.active.filter((a) => !a.countryId || a.countryId === here.value));
/** The company as it will be once they finish. */
const built = computed<Company>(() => underWay.value.reduce((c, a) => withAction(a.defId, c), p.value));
/** What the running projects will do to each bar: on its way, so drawn striped, not solid. */
const going = computed<Effects>(() =>
    underWay.value.length
        ? changes(
              p.value,
              built.value,
              underWay.value.map((a) => a.defId),
              null
          )
        : {}
);
/** What the action in hand would add on top of that: muted, since it is not bought. */
const effects = computed<Effects>(() => {
    const id = inHand.value;
    return id ? changes(built.value, withAction(id, built.value), [id], id) : {};
});

const meters = computed<Meter[]>(() =>
    [teamMeter.value, ...deptMeters.value].map((m) => ({
        ...m,
        going: going.value[m.label],
        after: effects.value[m.label]
    }))
);
/** Where a stretch of a bar between two fills sits. */
const stretch = (a: number, b: number) => ({ left: Math.min(a, b) * 100 + '%', width: Math.abs(b - a) * 100 + '%' });
/** Months the share trend looks back over. */
const TREND_MONTHS = 3;
/** Share in this region: a result of everything else, so a figure with its direction, not a bar. */
const shareStat = computed<Meter>(() => {
    const share = p.value.markets[here.value].share;
    const then = game.state!.history.at(-1 - TREND_MONTHS)?.regions[here.value];
    const past = then?.drivers?.market ? (then.local + then.shipped) / then.drivers.market : null;
    const move = past === null ? 0 : Math.round((share - past) * 1000) / 10;
    const label = past === null ? 'Share here' : `Share · ${TREND_MONTHS} mo`;
    const value = pct(share, 1) + (move ? ` ${move > 0 ? '+' : '−'}${Math.abs(move).toFixed(1)}` : '');
    // Losing a tenth of the share in a quarter is serious; any fall is worth a look.
    const tone = move < 0 ? (past && share < past * 0.9 ? 'bad' : 'warn') : '';
    return { label, value, fill: 0, tone, stat: move > 0 ? '▲' : move < 0 ? '▼' : '▬' };
});

/** How fast a bar is climbing, when faster than normal. */
const speedNote = (mult: number) => (mult > 1 ? ` · ${pct(mult)} speed` : '');
const deptMeters = computed<Meter[]>(() => {
    const m = p.value.markets[here.value];
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    if (props.dept === 'growth')
        return [
            {
                label: 'Awareness',
                value: pct(m.awareness) + speedNote(awarenessSpeedMult(p.value, here.value)),
                fill: clamp(m.awareness),
                tone: ''
            },
            {
                label: 'Reach',
                value: pct(m.reach) + speedNote(reachSpeedMult(p.value, here.value)),
                fill: clamp(m.reach),
                tone: ''
            },
            shareStat.value
        ];
    if (props.dept === 'product') {
        const appeal = appealOf(p.value);
        const age = Math.round(p.value.product.ageMonths);
        return [
            { label: 'Appeal', value: appeal.toFixed(0), fill: clamp(appeal / 100), tone: '' },
            {
                label: 'Phone age',
                // The age, and how fast it is climbing (100% is normal; Design, the operating system and the CTO slow it).
                value: `${age} mo · ${pct(agingRate(p.value))}`,
                fill: clamp(age / 48),
                tone: age > 36 ? 'bad' : age > 24 ? 'warn' : ''
            },
            // How much harder the offer pulls in markets held for a year (the ecosystem).
            {
                label: 'Loyalty',
                value: `+${pct(loyaltyMult(p.value, 12) - 1)}`,
                fill: clamp((loyaltyMult(p.value, 12) - 1) / (RULES.tracks.loyalty * 3)),
                tone: ''
            }
        ];
    }
    if (props.dept === 'operations') {
        const demand = Math.floor(m.demand);
        const met = demand ? m.units / demand : 1;
        // How much of what the lines can make was made last month: empty until the factory has work.
        const used = m.capacity ? m.produced / m.capacity : 0;
        const cost = regionUnitCost(game.state!, p.value, here.value);
        // The bar is what has been taken off the cost of the phone as first built.
        const plain = regionUnitCost(game.state!, { ...toRaw(p.value), completed: {} }, here.value);
        return [
            {
                label: 'Capacity',
                value: `${num(m.capacity)}/mo · ${pct(used)} used`,
                fill: clamp(used),
                tone: used >= 0.95 ? 'warn' : ''
            },
            {
                label: 'Unit cost',
                value: `$${cost}`,
                fill: plain > 0 ? clamp(((plain - cost) / plain) * 2.5) : 0,
                tone: ''
            },
            {
                label: 'Running cost',
                value: `${money(runningCost(p.value))}/mo`,
                // Against what the region earns; empty until it earns anything.
                fill: m.revenue > 0 ? clamp(runningCost(p.value) / m.revenue) : 0,
                tone: ''
            },
            {
                // A result of capacity against orders: a status, and only loud when phones are missing.
                label: 'Demand',
                value: met >= 0.95 ? 'Met' : `Short ${pct(1 - met)}`,
                fill: 0,
                tone: met < 0.6 ? 'bad' : met < 0.95 ? 'warn' : '',
                stat: met >= 0.95 ? '✓' : '⚠'
            }
        ];
    }
    if (props.finance) {
        const line = creditLimit(p.value);
        const long = termLimit(p.value);
        const owed = termDebt(p.value);
        const price = game.state!.stock.price;
        return [
            {
                label: 'Credit',
                value: `${money(p.value.debt)} of ${money(line)} · ${pct(annualInterestRate(p.value, game.state!.month), 1)}`,
                fill: clamp(p.value.debt / Math.max(1, line)),
                tone: p.value.debt > line * 0.8 ? 'bad' : p.value.debt > line * 0.5 ? 'warn' : ''
            },
            {
                label: 'Loans',
                value: `${money(owed)} of ${money(long)}`,
                fill: clamp(owed / Math.max(1, long)),
                tone: owed > long * 0.8 ? 'warn' : ''
            },
            {
                label: 'Share price',
                value: `$${price.toFixed(2)}`,
                fill: clamp(price / game.objectives!.goal),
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
/** The team picture: who is there, plus, faintly, what the hire or training on screen would add. */
const teamArt = computed(() => {
    const key = team.value;
    const skill = skillOf(p.value, key);
    const training = trainingLeft(p.value, key) > 0;
    const open = selected.value === 'team' ? part_.value : '';
    return {
        people: teamSize(p.value, key),
        need: supportNeed(p.value, key),
        skill,
        skillName: skillName(skill),
        top: TOP_SKILL,
        coming: open === 'headcount' ? RULES.staff.step : 0,
        upkeep: teamSplit(p.value, key).upkeep,
        building: teamSplit(p.value, key).building,
        consultantCost: consultants(p.value, key) ? `${money(consultantCost(p.value, key))}/mo` : '',
        training,
        nextSkill: open === 'skill' && !training && skill < TOP_SKILL
    };
});
/** The factory picture: what stands, what is being built (striped) and what the action on screen would add (faint). */
const plantArt = computed(() => {
    const w = here.value;
    const m = p.value.markets[w];
    const F = RULES.supply;
    const coming = (id: 'factory' | 'line') =>
        p.value.active.some((a) => a.defId === id && a.countryId === w) ? 'going' : inHand.value === id ? 'muted' : '';
    return {
        factories: m.factories,
        lines: m.lines,
        perFactory: F.factory.maxLines,
        included: F.factory.includedLines,
        shifts: m.shifts,
        maxShifts: F.shifts.max,
        trucks: !!trucks.value,
        line: coming('line'),
        factory: coming('factory'),
        shift: inHand.value === 'shift'
    } as const;
});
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
    if (p.value.funds[seat.value] < 0)
        return `This department's fund is overdrawn by ${money(-p.value.funds[seat.value])}. Nothing can be bought until it recovers.`;
    const need = supportNeed(p.value, team.value);
    const have = teamSize(p.value, team.value);
    if (have < need)
        return `This team is too small for what it has built: ${have} of the ${need} people needed. Consultants cover the gap at ${money(consultantCost(p.value, team.value))}/mo from this fund. Hire under Headcount to send them home.`;
    if (props.dept === 'growth' && p.value.marketingPaused)
        return 'The Marketing fund cannot cover advertising, so awareness is fading.';
    return '';
});
</script>

<template>
    <div class="dept-screen" role="dialog" :aria-label="DEPTS.find((d) => d.id === dept)!.name">
        <div v-if="finance && game.ask" class="ask-banner" role="status">
            <span>{{ game.ask.text }}</span>
            <button class="btn primary" @click="game.leaveFinance()">‹ Back to {{ game.ask.back.label }}</button>
        </div>
        <header class="dept-title">
            <OfficerAvatar v-if="chief" :name="chief.name" :region="p.homeId" />
            <span v-else class="ico">{{ deptDef.icon }}</span>
            <div>
                <h2>
                    {{ finance ? 'Finance' : dept === 'governance' ? 'Legal' : deptDef.name
                    }}<span v-if="where" class="where"> · {{ regionName }}</span>
                </h2>
                <div v-if="notEntered" class="elsewhere">
                    You do not sell in {{ notEntered }} yet, so this is {{ regionName }}. Enter {{ notEntered }} from
                    its panel on the map.
                </div>
                <div v-else-if="dept === 'governance' && !atHome" class="muted hq-note">
                    Compliance is built here. Legal is run from
                    {{ COUNTRY_BY_ID[p.homeId].name }}.
                </div>
                <div v-else-if="chief" class="muted small">
                    {{ role.title }} {{ chief.name }} · {{ loyaltyMood(chief.loyalty).name }}
                </div>
                <div v-else class="muted small">{{ deptDef.blurb }}</div>
            </div>
            <nav v-if="projects.length" class="dept-projects" aria-label="Projects running in this department">
                <button
                    v-for="x in projects"
                    :key="x.uid"
                    class="dproj"
                    :class="{ stalled: x.stalled }"
                    :disabled="x.fixed"
                    :aria-label="`${x.name}, ${x.sub}, ${Math.round(x.done * 100)}% done`"
                    @click="x.run"
                >
                    <span class="pico">{{ x.icon }}</span>
                    <span class="ptxt"
                        ><b>{{ x.name }}</b
                        ><small>{{ x.sub }}</small></span
                    >
                    <i :style="{ width: x.done * 100 + '%' }"></i>
                </button>
            </nav>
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
                <span v-if="waiting(r.id)" class="tab-badge" :aria-label="`${waiting(r.id)} cases to answer`"
                    >⚖ {{ waiting(r.id) }}</span
                >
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
                                    :class="[t.state, { sel: selected === t.key }]"
                                    :style="{ '--p': t.progress }"
                                    :aria-label="`${lane.name}${lane.tiles.length > 1 || t.badge ? ' ' + t.badge : ''}: ${t.state}`"
                                    @click="pick(t.key)"
                                >
                                    <span class="ico">{{ t.icon }}</span>
                                    <span v-if="t.badge" class="num">{{ t.badge }}</span>
                                    <span v-if="t.firm" class="firm" aria-label="Consulting firm">🏢</span>
                                </button>
                            </div>
                            <div class="lane-name">{{ lane.name }}</div>
                        </div>
                    </div>
                </section>
                <p v-if="!chief" class="dept-locked muted">
                    Hire a {{ role.title }} to open {{ role.dept }}. Its actions appear here once the seat is filled.
                </p>
            </div>

            <aside class="inspector" aria-live="polite">
                <template v-if="inspector">
                    <button v-if="inspector.back" class="insp-back" @click="inspector.back.run">
                        {{ inspector.back.label }}
                    </button>
                    <div class="insp-head">
                        <OfficerAvatar v-if="inspector.avatar" :name="inspector.avatar" :region="p.homeId" />
                        <span v-else class="insp-ico">{{ inspector.icon }}</span>
                        <div>
                            <div class="muted small">{{ inspector.title }}</div>
                            <b>{{ inspector.name }}</b>
                        </div>
                        <button
                            v-if="inspector.corner"
                            class="insp-corner"
                            :aria-label="inspector.corner.label"
                            :title="inspector.corner.label"
                            @click="inspector.corner.run"
                        >
                            {{ inspector.corner.icon }}
                        </button>
                    </div>
                    <template
                        v-for="row in [inspector.parts, inspector.levels]"
                        :key="row === inspector.parts ? 'parts' : 'levels'"
                    >
                        <div
                            v-if="row?.length && (row === inspector.parts || row.length > 1)"
                            class="insp-icons"
                            role="tablist"
                            :style="
                                row === inspector.parts && inspector.heads?.length === 1
                                    ? { gridTemplateColumns: 'repeat(' + inspector.heads[0].span + ', minmax(0, 1fr))' }
                                    : undefined
                            "
                            :aria-label="row === inspector.parts ? 'Action' : 'Level'"
                        >
                            <template v-if="row === inspector.parts">
                                <span
                                    v-for="h in inspector.heads ?? []"
                                    :key="h.title"
                                    class="grp"
                                    :style="{ gridColumn: 'span ' + h.span }"
                                    >{{ h.title }}</span
                                >
                            </template>
                            <button
                                v-for="x in row"
                                :key="x.badge + x.label"
                                class="pick"
                                role="tab"
                                :aria-selected="x.on"
                                :aria-label="`${x.label} ${x.badge}`"
                                @click="x.run"
                            >
                                <span class="node" :class="x.state" :style="{ '--p': x.progress }">
                                    <span class="ico">{{ x.icon }}</span>
                                    <span v-if="x.badge" class="num">{{ x.badge }}</span>
                                </span>
                                <span class="lane-name">{{ x.label }}</span>
                            </button>
                        </div>
                    </template>
                    <FactoryArt v-if="inspector.plant" class="insp-plant" v-bind="plantArt" />
                    <TeamArt v-if="inspector.team" v-bind="teamArt" />
                    <div v-if="inspector.plan" class="insp-plan">
                        <div
                            class="plan-bar"
                            role="img"
                            :aria-label="`${inspector.plan.upkeep} assigned, ${inspector.plan.building} building, ${inspector.plan.free} free`"
                        >
                            <i class="upkeep" :style="{ flexGrow: inspector.plan.upkeep }"></i>
                            <i class="loan" :style="{ flexGrow: inspector.plan.loan }"></i>
                            <i class="building" :style="{ flexGrow: inspector.plan.building }"></i>
                            <i class="free" :style="{ flexGrow: inspector.plan.free }"></i>
                            <u
                                v-if="inspector.plan.ahead && inspector.plan.have"
                                :style="{
                                    left: Math.min(100, (inspector.plan.ahead / inspector.plan.have) * 100) + '%'
                                }"
                            ></u>
                        </div>
                        <ul class="plan-key">
                            <li>
                                <i class="upkeep"></i>Assigned <b>{{ inspector.plan.upkeep }}</b>
                            </li>
                            <li>
                                <i class="building"></i>Building <b>{{ inspector.plan.building }}</b>
                            </li>
                            <li v-if="inspector.plan.loan">
                                <i class="loan"></i>Opening markets <b>{{ inspector.plan.loan }}</b>
                            </li>
                            <li>
                                <i class="free"></i>Free <b>{{ inspector.plan.free }}</b>
                            </li>
                        </ul>
                        <p v-if="inspector.plan.ahead" class="plan-ahead">
                            ▲ Assigned is heading to {{ inspector.plan.ahead }} as sales grow
                        </p>
                        <ul v-if="inspector.plan.projects.length" class="plan-projects">
                            <li v-for="x in inspector.plan.projects" :key="x.name" :class="{ stalled: x.stalled }">
                                <span>{{ x.name }}</span><span>{{ x.people }} people</span><b>{{ x.eta }}</b>
                            </li>
                        </ul>
                    </div>
                    <p v-if="inspector.text" class="insp-text">{{ inspector.text }}</p>
                    <div v-if="inspector.needs?.length" class="insp-needs" aria-label="What this project needs">
                        <component
                            :is="n.run ? 'button' : 'div'"
                            v-for="n in inspector.needs"
                            :key="n.label"
                            class="need"
                            :class="n.tone"
                            :aria-label="`${n.label}: ${n.value}${n.sub ? ', ' + n.sub : ''}`"
                            @click="n.run?.()"
                        >
                            <span class="nico">{{ n.icon }}</span>
                            <small>{{ n.label }}</small>
                            <b>{{ n.value }}</b>
                            <span v-if="n.dots" class="dots"
                                ><i v-for="k in n.dots.total" :key="k" :class="{ on: k <= n.dots.on }"></i
                            ></span>
                            <small v-if="n.sub" class="nsub">{{ n.sub }}</small>
                        </component>
                    </div>
                    <OsArt
                        v-if="inspector.software"
                        class="insp-phone"
                        :os="timesCompleted(p, 'os')"
                        :ecosystem="timesCompleted(p, 'ecosystem')"
                        :name="p.name"
                    />
                    <PhoneArt
                        v-if="inspector.phone"
                        class="insp-phone"
                        :generation="p.product.generation"
                        :appeal="Math.round(appealOf(p))"
                        :age="Math.round(p.product.ageMonths)"
                        :phase="lifecyclePhase(p.product.ageMonths)"
                        :name="p.name"
                    />
                    <button v-if="inspector.main" class="btn big primary insp-main" @click="inspector.main.run">
                        {{ inspector.main.label }}
                    </button>
                    <dl v-if="inspector.rows?.length" class="insp-rows">
                        <div v-for="r in inspector.rows" :key="r.name" :class="{ me: r.me }">
                            <dt>{{ r.name }}</dt>
                            <dd>{{ r.value }}</dd>
                        </div>
                    </dl>
                    <ul v-if="inspector.facts.length" class="insp-facts">
                        <li v-for="f in inspector.facts" :key="f">{{ f }}</li>
                    </ul>
                    <template v-if="inspector.memos?.length">
                        <small class="muted insp-memo-head">📝 Memos on file · {{ inspector.memos.length }}</small>
                        <button
                            v-for="(m, i) in inspector.memos"
                            :key="i"
                            class="insp-memo"
                            :class="{ open: openMemo === i }"
                            :aria-expanded="openMemo === i"
                            @click="openMemo = openMemo === i ? null : i"
                        >
                            <small class="muted"
                                >{{ m.when }} <i>{{ openMemo === i ? '▾' : '▸' }}</i></small
                            >
                            <b>{{ m.title }}</b>
                            <span class="body">{{ m.text }}</span>
                            <dl v-if="openMemo === i && m.rows?.length" class="insp-rows">
                                <div v-for="r in m.rows" :key="r.name" :class="{ me: r.me }">
                                    <dt>{{ r.name }}</dt>
                                    <dd>{{ r.value }}</dd>
                                </div>
                            </dl>
                        </button>
                    </template>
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
                            <span v-if="inspector.progress.label">{{ inspector.progress.label }}</span>
                            <span v-else>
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
                        <div v-if="inspector.dial" class="insp-dial">
                            <div class="dial-head">
                                <span>👥 Crew</span>
                                <b>{{ inspector.dial.value }} of {{ inspector.dial.max }}</b>
                            </div>
                            <div class="dial-row">
                                <button
                                    class="btn"
                                    aria-label="One person fewer"
                                    :disabled="inspector.dial.value <= inspector.dial.min"
                                    @click="inspector.dial.set(inspector.dial.value - 1)"
                                >
                                    −
                                </button>
                                <input
                                    type="range"
                                    step="1"
                                    aria-label="People on this project"
                                    :min="inspector.dial.min"
                                    :max="inspector.dial.max"
                                    :value="inspector.dial.value"
                                    @input="inspector.dial.set(+($event.target as HTMLInputElement).value)"
                                />
                                <button
                                    class="btn"
                                    aria-label="One person more"
                                    :disabled="inspector.dial.value >= inspector.dial.max"
                                    @click="inspector.dial.set(inspector.dial.value + 1)"
                                >
                                    +
                                </button>
                            </div>
                            <small class="muted">{{ inspector.dial.note }}</small>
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
                                <small v-if="a.over" class="over">{{ a.over }}</small>
                                <span>{{ a.label }}</span>
                                <small v-if="a.sub">{{ a.sub }}</small>
                            </button>
                        </div>
                    </div>
                </template>
                <div v-else-if="dept === 'product'" class="insp-empty">
                    <PhoneArt
                        :generation="p.product.generation"
                        :appeal="Math.round(appealOf(p))"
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
                    <FactoryArt v-else-if="dept === 'operations'" v-bind="plantArt" />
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

        <footer class="dept-bar" :class="{ wide: meters.length > 4 }">
            <button class="budget" aria-label="Adjust budgets" @click="game.panel = 'budget'">
                <span class="muted small">Budget · {{ Math.round(p.budgetShare[seat] * 100) }}%</span>
                <b :class="{ neg: p.funds[seat] < 0 }">{{ money(p.funds[seat]) }}</b>
                <small v-if="p.leak?.[seat]" class="leak">−{{ money(p.leak[seat]) }}/mo discretionary</small>
            </button>
            <div
                v-for="m in meters"
                :key="m.label"
                class="dmeter"
                :class="[m.tone, { tap: m.opens, stat: m.stat }]"
                @click="m.opens && openMeter(m.opens)"
            >
                <div class="dmeter-head">
                    <span>{{ m.label }}</span>
                    <b
                        ><i v-if="m.stat" class="mark">{{ m.stat }}</i
                        >{{ m.value }}<em v-if="m.after" class="after"> → {{ m.after.value }}</em
                        ><em v-else-if="m.going" class="going"> ⇢ {{ m.going.value }}</em></b
                    >
                </div>
                <div v-if="!m.stat" class="dmeter-bar">
                    <i :style="{ width: m.fill * 100 + '%' }"></i>
                    <u
                        v-if="m.going && m.going.fill >= 0 && m.going.fill !== m.fill"
                        class="going"
                        :style="stretch(m.fill, m.going.fill)"
                    ></u>
                    <u
                        v-if="m.after && m.after.fill >= 0"
                        :style="stretch(m.going && m.going.fill >= 0 ? m.going.fill : m.fill, m.after.fill)"
                    ></u>
                </div>
            </div>
            <button
                v-if="badge"
                class="dbadge"
                :class="{ on: badge.on, sel: selected === badge.key }"
                :aria-label="`Badge: ${badge.name}${badge.on ? '' : ', not earned yet'}`"
                @click="pick(badge.key)"
            >
                <span class="ico">{{ badge.icon }}</span>
                <span class="txt">
                    <small>{{ badge.label }}</small>
                    <b v-if="!badgeAfter">{{ badge.name }}</b>
                    <b v-else class="after"
                        >→ {{ badgeAfter.name }}{{ badgeAfter.on || badgeAfter.key === 'class' ? '' : ' lost' }}</b
                    >
                </span>
            </button>
        </footer>
    </div>
</template>
