import { defineStore } from 'pinia';
import { startMusic, stopMusic } from '../services/music';
import { computed, ref, shallowRef } from 'vue';
import { alerts } from '../engine/alerts';
import { objectives as computeObjectives, getPlayer, globalShare } from '../engine/scoring';
import { applyCommand, createGame, tick } from '../engine/simulation';
import type { Dept, GameCommand, GameState } from '../engine/types';
import { clearSave, loadGame, saveGame } from '../services/saveGame';

export type MapMode = 'share' | 'awareness' | 'profit' | 'competition' | 'supply';

/** What the map is coloured by; the region panel shows the matching view. */
export const MAP_MODES: { id: MapMode; name: string }[] = [
    { id: 'share', name: 'Share' },
    { id: 'awareness', name: 'Awareness' },
    { id: 'profit', name: 'Profit' },
    { id: 'competition', name: 'Rivals' },
    { id: 'supply', name: 'Supply' }
];
export type Panel = Dept | 'finance' | 'report' | 'news' | 'budget' | 'share' | 'ceo' | null;

/** Real milliseconds per simulated month at 1x speed. */
const MONTH_MS = 10_000;
const FRAME_MS = 100;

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
    const blocked = computed(
        () =>
            !state.value ||
            state.value.status !== 'playing' ||
            !!state.value.pending ||
            !!state.value.warning ||
            state.value.budgetDue
    );

    /** Time stands still while a department screen is open, and picks up at the same speed when it closes. */
    const DEPT_PANELS: Panel[] = ['growth', 'product', 'operations', 'governance', 'finance'];
    const held = computed(() => DEPT_PANELS.includes(panel.value) || firmUid.value !== null);

    function notify(message: string, ms = 2600) {
        toast.value = message;
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => (toast.value = ''), ms);
    }

    /** Warnings worth stopping the clock for when they first appear: the ones that take something away. */
    function urgent(s: GameState) {
        return alerts(s, getPlayer(s)).filter((a) => /^(short|officer|board|scrutiny)-?/.test(a.key));
    }

    function persist() {
        if (state.value) void saveGame(state.value).then(() => (hasSave.value = true));
    }

    function step() {
        if (!state.value || blocked.value) return;
        const before = urgent(state.value);
        const result = tick(state.value);
        state.value = result.state;
        // Something new has gone wrong: stop, so it is not missed at speed. The player restarts the clock.
        const fresh =
            result.state.status === 'playing'
                ? urgent(result.state).find((a) => !before.some((b) => b.key === a.key))
                : undefined;
        if (fresh) {
            speed.value = 0;
            notify(`Paused: ${fresh.title}, ${fresh.note}`, 8000);
        }
        monthProgress.value = 0;
        if (result.state.month % 3 === 0 || result.state.status !== 'playing') persist();
        // A board warning stops the clock for good: the player restarts it once they have dealt with it.
        if (result.state.status !== 'playing' || result.state.warning) speed.value = 0;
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
        monthProgress,
        selectedCountryId,
        mapMode,
        panel,
        budgetBack,
        deptRegion,
        openDept,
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
