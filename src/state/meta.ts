/**
 * Permanent meta-progression for the logged-in account: Soul Shards, highest unlocked level and upgrade tiers.
 * Persisted to the logged-in user's row in the Users table (see account.ts).
 */
import { useSyncExternalStore } from 'react';
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';

export interface MetaState { shards: number; highestLevel: number; tiers: Record<string, number> }

const EMPTY: MetaState = { shards: 0, highestLevel: 1, tiers: {} };

let state: MetaState = { ...EMPTY };
let saver: ((s: MetaState) => Promise<void>) | null = null; // writes to the active user's row in the Users table
let saveChain: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

function notify() { for (const l of listeners) l(); }

/** Queue a save of the current values to the active user's row in the Users table. */
function save() {
    if (!saver) return; // nobody logged in: never write
    const write = saver;
    const snapshot = state;
    saveChain = saveChain.then(() => write(snapshot)).catch(() => { /* offline: next change retries */ });
}

function commit(next: MetaState) {
    state = next;
    save(); // immediate sync after every earn / level / purchase
    notify();
}

/** Parse a stored profile; returns null if missing or corrupt. */
export function parseProfile(raw: string | null | undefined): MetaState | null {
    if (!raw) return null;
    try {
        const p = JSON.parse(raw) as Partial<MetaState>;
        return { shards: p.shards ?? 0, highestLevel: Math.max(1, p.highestLevel ?? 1), tiers: p.tiers ?? {} };
    } catch { return null; }
}

export const emptyProfile = (): MetaState => ({ ...EMPTY, tiers: {} });

export const meta = {
    get: () => state,
    subscribe(l: () => void) { listeners.add(l); return () => { listeners.delete(l); }; },
    /** Attach a logged-in account and load its profile into memory (does not write). */
    bindUser(profile: MetaState, persist: (s: MetaState) => Promise<void>) { saver = persist; state = profile; notify(); },
    /** Wait for every queued save to land. */
    flush(): Promise<void> { return saveChain; },
    /** Clear the active session from memory. Does NOT touch the database. */
    unbindUser() { saver = null; state = emptyProfile(); notify(); },
    addShards(n: number) { if (n > 0) commit({ ...state, shards: state.shards + n }); },
    unlockLevel(level: number) { if (level > state.highestLevel) commit({ ...state, highestLevel: level }); },
    tier(id: string) { return state.tiers[id] ?? 0; },
    /** Spend shards to raise a node one tier. Returns true on success. */
    buy(id: string): boolean {
        const def = UPGRADES.find((u) => u.id === id);
        if (!def) return false;
        const tier = meta.tier(id);
        if (tier >= MAX_TIER) return false;
        const cost = upgradeCost(tier);
        if (state.shards < cost) return false;
        commit({ ...state, shards: state.shards - cost, tiers: { ...state.tiers, [id]: tier + 1 } });
        return true;
    },
};

export function useMeta<T>(selector: (s: MetaState) => T): T {
    return useSyncExternalStore(meta.subscribe, () => selector(state));
}

export const MAX_TIER = 10;

export type TreeId = 'Infrastructure' | 'Summons' | 'Alchemy';
export interface UpgradeDef {
    id: string; tree: TreeId; icon: string; title: string;
    /** Effect text for a given tier, e.g. now(3) = "Start with 130 Ectoplasm" */
    now: (tier: number) => string;
}

/** Cost to buy the NEXT tier: (current tier + 1) * 2 Soul Shards. */
export const upgradeCost = (currentTier: number) => (currentTier + 1) * 2;

const fix = (n: number) => String(Math.round(n * 10) / 10);

export const UPGRADES: UpgradeDef[] = [
    { id: 'harvestMoon', tree: 'Infrastructure', icon: '🌕', title: 'Harvest Moon', now: (t) => `Start with ${100 + 10 * t} Ectoplasm` },
    { id: 'masonryMagic', tree: 'Infrastructure', icon: '🧱', title: 'Masonry Magic', now: (t) => `Repair costs ${repairCostAt(t)} Ecto` },
    { id: 'reinforcedVault', tree: 'Infrastructure', icon: '🏚️', title: 'Reinforced Vault', now: (t) => `Crypt starts with ${10 + t} Integrity` },
    { id: 'calcium', tree: 'Summons', icon: '💀', title: 'Calcium Infusion', now: (t) => `${5 * t}% chance for 2x damage` },
    { id: 'shrapnel', tree: 'Summons', icon: '🎃', title: 'Gourde Shrapnel', now: (t) => `Splash radius +${fix(0.2 * t)} tiles` },
    { id: 'alpha', tree: 'Summons', icon: '🐺', title: 'Alpha Strain', now: (t) => `Werewolf Minion lasts ${30 + 3 * t}s` },
    { id: 'quickCauldron', tree: 'Alchemy', icon: '⚗️', title: 'Quick Cauldron', now: (t) => `Poltergeist lasts ${10 + t} sec` },
    { id: 'lingeringHaze', tree: 'Alchemy', icon: '🧪', title: 'Lingering Haze', now: (t) => `Grave-Rot lasts ${5 + t} sec` },
    { id: 'deepDistillation', tree: 'Alchemy', icon: '🔮', title: 'Deep Distillation', now: (t) => `Elixir costs ${120 - 4 * t} Ecto` },
];

function repairCostAt(t: number) { return Math.max(1, Math.round(10 - 0.6 * t)); }

/* ---- values the game reads (all scale linearly up to Tier 10) ---- */
export const startEcto = () => 100 + 10 * meta.tier('harvestMoon');
export const repairCost = () => repairCostAt(meta.tier('masonryMagic'));
export const startHealth = () => 10 + meta.tier('reinforcedVault');
export const skeletonCritChance = () => 0.05 * meta.tier('calcium');
export const catapultSplashBonus = () => 0.2 * meta.tier('shrapnel');
export const minionLife = () => 30 + 3 * meta.tier('alpha');
export const poltergeistDuration = () => 10 + meta.tier('quickCauldron');
export const poisonDotSeconds = () => 5 + meta.tier('lingeringHaze');
export const castCost = (kind: 'poltergeist' | 'poison' | 'elixir') =>
    kind === 'poltergeist' ? 80 : kind === 'poison' ? 60 : 120 - 4 * meta.tier('deepDistillation');
