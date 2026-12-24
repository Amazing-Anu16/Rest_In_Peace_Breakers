/**
 * Tiny external store bridging game code (Pixi ticker, SDK callbacks, plain
 * modules) and React — no state-library dependency. Game code calls
 * store.patch(); React components subscribe with useStore(selector).
 *
 * Keep this store for UI-FACING state only (phase, HUD numbers, popups).
 * Per-frame simulation state stays inside the Pixi scene — patching the
 * store every frame re-renders React every frame.
 */
import { useSyncExternalStore } from 'react';

/** The UI-facing app state. ADAPT: extend alongside the initial state below. */
export interface AppState {
    /** 'loading' → 'menu' → 'playing' (ADAPT: add your own screens/phases) */
    phase: 'loading' | 'portal' | 'menu' | 'upgrades' | 'playing';
    /** 0..1 progress of the critical-asset warm during 'loading' */
    loadProgress: number;
    /** Set by the host's onPause/onResume lifecycle hooks */
    paused: boolean;
    /** ADAPT: demo HUD value — replace with your game's UI-facing state */
    score: number;
    ecto: number;
    health: number;
    maxHealth: number;
    /** username (unique id in the Users table) of the logged-in player, or null */
    active_user_id: string | null;
    /** level the next run should start at (null = resume at the saved highest level) */
    startLevel: number | null;
    runShards: number;
    /** potion currently being aimed (cost already paid) */
    cast: 'poltergeist' | 'poison' | 'elixir' | null;
    summon: 'tombstone' | 'skeleton' | 'banshee' | 'catapult' | 'werewolf' | null;
    repair: boolean;
    /** placed tower the player tapped (drives the INFO panel) */
    selected: { kind: 'tombstone' | 'skeleton' | 'banshee' | 'catapult' | 'werewolf'; integrity: number; max: number } | null;
    info: string;
    intruders: { teen: number; vlogger: number; hunter: number; exorcist: number; vandal: number; boss: number };
    remaining: number;
    total: number;
    level: number;
    victory: boolean;
    notice: string;
    waveActive: boolean;
    gameOver: boolean;
    /** tile the player tapped to build on (null = menu closed) */
    buildTile: { c: number; r: number } | null;
}

const listeners = new Set<() => void>();

let state: AppState = {
    phase: 'loading',
    loadProgress: 0,
    paused: false,
    score: 0,
    ecto: 100,
    health: 10,
    maxHealth: 10,
    active_user_id: null,
    startLevel: null,
    runShards: 0,
    cast: null,
    summon: null,
    repair: false,
    selected: null,
    info: '',
    intruders: { teen: 0, vlogger: 0, hunter: 0, exorcist: 0, vandal: 0, boss: 0 },
    remaining: 0,
    total: 0,
    level: 1,
    victory: false,
    notice: '',
    waveActive: false,
    gameOver: false,
    buildTile: null,
};

export const store = {
    /** Read the current state (from game code; in React use useStore). */
    get: (): AppState => state,
    /** Shallow-merge a partial update and notify React subscribers. */
    patch(partial: Partial<AppState>): void {
        state = { ...state, ...partial };
        for (const l of listeners) l();
    },
    subscribe(l: () => void): () => void {
        listeners.add(l);
        return () => listeners.delete(l);
    },
};

/**
 * React hook. IMPORTANT: the selector must return a primitive or a stable
 * reference (e.g. s => s.phase). Returning a fresh object/array each call
 * makes React re-render forever.
 */
export function useStore<T = AppState>(
    selector: (s: AppState) => T = (s) => s as unknown as T
): T {
    return useSyncExternalStore(store.subscribe, () => selector(state));
}
