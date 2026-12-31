import { splitLegalFund } from '../engine/budget';
import { openDB } from 'idb';
import type { GameState } from '../engine/types';

const DB_NAME = 'corporate-inc';
const STORE = 'saves';
const SLOT = 'autosave';
const SAVE_VERSION = 30;

function db() {
    return openDB(DB_NAME, 1, {
        upgrade(database) {
            if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
        }
    });
}

export async function saveGame(state: GameState): Promise<void> {
    await (await db()).put(STORE, { saveVersion: SAVE_VERSION, savedAt: Date.now(), state }, SLOT);
}

/** Returns the saved game, or null if there is none or it is from an incompatible version. */
export async function loadGame(): Promise<GameState | null> {
    try {
        const record = await (await db()).get(STORE, SLOT);
        if (!record || record.saveVersion !== SAVE_VERSION || record.state?.version !== SAVE_VERSION) return null;
        const state = record.state as GameState;
        for (const c of state.companies) splitLegalFund(c);
        return state;
    } catch {
        return null;
    }
}

export async function clearSave(): Promise<void> {
    await (await db()).delete(STORE, SLOT);
}
