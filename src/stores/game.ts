import { defineStore } from 'pinia';
import { startMusic, stopMusic } from '../services/music';
import { computed, ref, shallowRef, watch } from 'vue';
import { objectives as computeObjectives, getPlayer, globalShare } from '../engine/scoring';
import { applyCommand, createGame, tick } from '../engine/simulation';
import type { Dept, GameCommand, GameState, MemoLink } from '../engine/types';
import { RULES } from '../industries/consumer-electronics';
import { clearSave, loadGame, saveGame } from '../services/saveGame';

export type MapMode = 'share' | 'awareness' | 'profit' | 'competition' | 'supply';

/** What the map is coloured by; the region panel shows the matching view. */
export const MAP_MODES: { id: MapMode; name: string }[] = [
    { id: 'share', name: 'Share' },
    // Awareness and reach together: who knows the phone, and who can find it in a shop.
    { id: 'awareness', name: 'Reach' },
    { id: 'profit', name: 'Profit' },
    { id: 'competition', name: 'Rivals' },
    { id: 'supply', name: 'Supply' }
];
const DEPT_IDS: unknown[] = ['growth', 'product', 'operations', 'governance'];
export type Panel = Dept | 'finance' | 'report' | 'news' | 'memos' | 'budget' | 'share' | 'ceo' | 'projects' | null;

/** Real milliseconds per simulated month at 1x speed. */
const MONTH_MS = 10_000;
const FRAME_MS = 100;

/** A department asking Finance for money: what it is for, and the screen to go back to afterwards. */
export interface FinanceAsk {
    text: string;
    /** The department's fund is short (Budgets); otherwise the company is short of cash (Financing). */
    fund: boolean;
    back: { panel: Panel; region?: string; tile?: string; label: string };
}

export const useGameStore = defineStore('game', () => {
    const state = shallowRef<GameState | null>(null);
    const speed = ref(0);
    const monthProgress = ref(0);
    const selectedCountryId = ref<string | null>(null);
    /** The tile a department screen should open on, set by whatever sent the player there. */
    const focus = ref('');
    /** The running action whose consulting-firm offer is open, by uid. */
    const firmUid = ref<number | null>(null);
    const mapMode = ref<MapMode>('share');
    const panel = ref<Panel>(null);
    /** The screen the budget dialog goes back to when it closes. */
    const budgetBack = ref<Panel>(null);
    /** The request a department has brought to Finance, while the player is there dealing with it. */
    const ask = ref<FinanceAsk | null>(null);
    /** The region whose market-entry project is open. */
    const entryRegion = ref<string | null>(null);
    /** Region tab shown in the department menus: a region id, or 'hq' for the company-wide teams. */
    const deptRegion = ref('');
    const toast = ref('');
    const hasSave = ref(false);

    let timer: ReturnType<typeof setInterval> | null = null;
    let last = 0;
    let toastTimer: ReturnType<typeof setTimeout> | null = null;

    const player = computed(() => (state.value ? getPlayer(state.value) : null));
    const objectives = computed(() => (state.value ? computeObjectives(state.value) : null));
    const share = computed(() => (state.value && player.value ? globalShare(state.value, player.value) : 0));
    const blocked = computed(() => !state.value || state.value.status !== 'playing' || state.value.budgetDue);

    /** Time stands still while a department screen is open, and picks up at the same speed when it closes. */
    const DEPT_PANELS: Panel[] = ['growth', 'product', 'operations', 'governance', 'finance'];
    const held = computed(() => DEPT_PANELS.includes(panel.value) || firmUid.value !== null);

    function notify(message: string, ms = 2600) {
        toast.value = message;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => (toast.value = ''), ms);
    }

    /** The year whose books have closed since the dashboard was last open. */
    const booksNew = ref(0);
    /** A decision waiting on the dashboard for the CEO. */
    const decision = computed(() => {
        const d = state.value?.status === 'playing' ? state.value.pending : null;
        return d && d.options.length > 1 ? d : null;
    });
    /** What is waiting on the dashboard: the count on its button. */
    const todo = computed(() => (decision.value ? 1 : 0) + (booksNew.value ? 1 : 0));
    /** The year the dashboard is announcing as closed: from the close until the dashboard is next shut. */
    const booksShown = ref(0);
    watch(panel, (now, was) => {
        if (now === 'report') booksNew.value = 0;
        else if (was === 'report') booksShown.value = 0;
    });

    function persist() {
        if (state.value) void saveGame(state.value).then(() => (hasSave.value = true));
    }

    function step() {
        if (!state.value || blocked.value) return;
        const closedBefore = state.value.closed?.year ?? 0;
        // Nothing pops up during the year: decisions wait on the dashboard, warnings and cases go to the Memos.
        const result = tick(state.value, [], { defer: true });
        state.value = result.state;
        const playing = result.state.status === 'playing';
        // A verdict or a milestone has nothing to choose: it is in the record already, so only say so.
        const told = playing ? result.state.pending : null;
        if (told && told.options.length <= 1) {
            notify(told.title, 6000);
            const done = applyCommand(result.state, { type: 'resolveDecision', option: 0 });
            if (done.ok) state.value = done.state;
        }
        // The books have closed: the one scheduled stop of the year, unless time is running too fast for it.
        const closed = result.state.closed;
        if (playing && closed && closed.year > closedBefore) {
            booksNew.value = closed.year;
            booksShown.value = closed.year;
            if (speed.value <= RULES.close.stopSpeed) {
                speed.value = 0;
                panel.value = 'report';
            } else notify(`Books closed for year ${closed.year - 1}. See the dashboard.`, 6000);
        }
        monthProgress.value = 0;
        if (result.state.month % 3 === 0 || !playing) persist();
        if (!playing) speed.value = 0;
        // Told that buyers are being turned away: the map turns to Supply, where the shortfall shows by region.
        if (result.state.warning?.kind === 'capacity') mapMode.value = 'supply';
    }

    function frame() {
        const now = performance.now();
        // Cap the delta so a stalled or backgrounded tab never produces catch-up ticks.
        const dt = Math.min(now - last, FRAME_MS * 3);
        last = now;
        if (speed.value === 0 || blocked.value || held.value || document.hidden) return;
        monthProgress.value += (dt * speed.value) / MONTH_MS;
        if (monthProgress.value >= 1) step();
    }

    function onVisibility() {
        if (document.hidden) speed.value = 0;
    }

    function startLoop() {
        if (timer) return;
        last = performance.now();
        timer = setInterval(frame, FRAME_MS);
        document.addEventListener('visibilitychange', onVisibility);
    }

    function stopLoop() {
        if (timer) clearInterval(timer);
        timer = null;
        document.removeEventListener('visibilitychange', onVisibility);
    }

    function begin(next: GameState) {
        state.value = next;
        speed.value = 0;
        monthProgress.value = 0;
        panel.value = null;
        // On phones the country panel covers half the map, so start with it closed.
        selectedCountryId.value = window.innerWidth > 900 ? getPlayer(next).homeId : null;
        startLoop();
    }

    function newGame(homeId: string, name: string, hq?: string, ceo?: string) {
        startMusic();
        const seed = (Date.now() ^ Math.floor(Math.random() * 0x7fffffff)) | 0;
        begin(createGame({ seed, homeId, name, hq, ceo }));
        persist();
    }

    async function continueGame() {
        // Sound has to start inside the click, before the save is read.
        startMusic();
        const saved = await loadGame();
        if (saved) begin(saved);
        else {
            stopMusic();
            notify('No compatible save found');
        }
    }

    async function checkSave() {
        hasSave.value = !!(await loadGame());
    }

    function quit() {
        persist();
        stopLoop();
        stopMusic();
        state.value = null;
        speed.value = 0;
    }

    async function abandon() {
        await clearSave();
        hasSave.value = false;
        stopLoop();
        stopMusic();
        state.value = null;
    }

    /** A memo's button: open the screen its writer points at. */
    function follow(go: MemoLink) {
        if (go.panel === 'projects') {
            entryRegion.value = go.region ?? null;
            panel.value = 'projects';
        } else if (go.panel === 'finance' || go.panel === 'budget' || go.panel === 'report' || go.panel === 'news') {
            focus.value = go.tile ?? '';
            // The cases: major ones are in the Memos, the rest in the News.
            if (go.panel === 'news') panel.value = player.value?.claims?.some((c) => c.major) ? 'memos' : 'news';
            else panel.value = go.panel;
        } else openDept(go.panel, go.region ?? player.value!.homeId, go.tile ?? '');
    }

    function command(cmd: GameCommand): boolean {
        if (!state.value) return false;
        const result = applyCommand(state.value, cmd);
        if (result.ok) state.value = result.state;
        else notify(result.error ?? 'Not possible');
        return result.ok;
    }

    /** Open a department menu on one region's tab. */
    /** Open a department screen in a region, optionally with one of its tiles already selected. */
    function openDept(dept: Dept, regionId: string, tile = '') {
        deptRegion.value = regionId;
        focus.value = tile;
        panel.value = dept;
    }

    /** A department that is short of money goes to Finance: Budgets for its fund, Financing for cash. */
    function meetFinance(request: FinanceAsk) {
        ask.value = request;
        focus.value = request.fund ? 'budgets' : 'financing';
        panel.value = 'finance';
    }
    /** Back from Finance to the screen that asked. */
    function leaveFinance() {
        const back = ask.value?.back;
        ask.value = null;
        if (!back) return;
        if (back.panel === 'projects') {
            entryRegion.value = back.region ?? null;
            panel.value = 'projects';
        } else if (back.panel && back.panel !== 'finance' && back.region !== undefined && DEPT_IDS.includes(back.panel))
            openDept(back.panel as Dept, back.region, back.tile ?? '');
        else panel.value = back.panel;
    }
    // The request is dropped as soon as the player goes anywhere but Finance and its budgets.
    watch(panel, (now) => {
        if (now !== 'finance' && now !== 'budget') ask.value = null;
    });

    function setSpeed(value: number) {
        speed.value = value;
    }

    function save() {
        persist();
        notify('Game saved');
    }

    return {
        state,
        speed,
        booksNew,
        booksShown,
        follow,
        decision,
        todo,
        monthProgress,
        selectedCountryId,
        mapMode,
        panel,
        budgetBack,
        entryRegion,
        deptRegion,
        openDept,
        ask,
        meetFinance,
        leaveFinance,
        focus,
        firmUid,
        toast,
        hasSave,
        player,
        objectives,
        share,
        blocked,
        held,
        newGame,
        continueGame,
        checkSave,
        quit,
        abandon,
        command,
        step,
        setSpeed,
        save,
        notify
    };
});
