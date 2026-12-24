/**
 * 'Users' table + account logic, stored in the RUN cloud database (appStorage).
 *
 * Table 'Users' — one record per row, key = users_<username>:
 *   username           string  (unique identifier)
 *   password           string  (salted hash "salt:hash" — the plain password is never stored)
 *   max_level_unlocked integer (default 1)
 *   soul_shards        integer (default 0)
 *   upgrades           string  (JSON of upgrade tiers; extra column so purchases persist)
 */
import RundotGameAPI from '@series-inc/rundot-game-sdk/api';
import { meta, type MetaState } from './meta.ts';
import { store } from './store.ts';

export interface UserRow {
    username: string;
    password: string;
    max_level_unlocked: number;
    soul_shards: number;
    upgrades: string;
}
export type AuthResult = { ok: true } | { ok: false; error: string };

const rowKey = (username: string) => `users_${username}`;
const legacyAccountKey = (username: string) => `acct_${username}`;

function validProgress(level: unknown, shards: unknown, tiers: unknown): boolean {
    return typeof level === 'number' && Number.isSafeInteger(level) && level >= 1 && level <= 25
        && typeof shards === 'number' && Number.isSafeInteger(shards) && shards >= 0
        && typeof tiers === 'object' && tiers !== null && !Array.isArray(tiers)
        && Object.values(tiers).every((tier) => typeof tier === 'number' && Number.isInteger(tier) && tier >= 0 && tier <= 10);
}

/* ---------------- Users table API ---------------- */
export const Users = {
    /** Query: find a row by its unique username. */
    async find(username: string): Promise<UserRow | null> {
        const raw = await RundotGameAPI.appStorage.getItem(rowKey(username));
        if (raw === null) return null;
        const row = JSON.parse(raw) as UserRow;
        if (!row || row.username !== username || typeof row.password !== 'string'
            || typeof row.upgrades !== 'string'
            || !validProgress(row.max_level_unlocked, row.soul_shards, JSON.parse(row.upgrades))) {
            throw new Error('Unreadable account record');
        }
        return row;
    },
    /** Insert a row. The unique constraint is enforced atomically; returns false if the username already exists. */
    async insert(row: UserRow): Promise<boolean> {
        const res = await RundotGameAPI.appStorage.compareAndSwap(rowKey(row.username), null, JSON.stringify(row));
        return res.swapped;
    },
    /** Update the stored values of an existing row. */
    async update(row: UserRow): Promise<void> {
        await RundotGameAPI.appStorage.setItem(rowKey(row.username), JSON.stringify(row));
    },
};

/* ---------------- password hashing ---------------- */
function fallbackHash(str: string): string {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}
async function hashWithSalt(salt: string, password: string): Promise<string> {
    const text = `${salt}:${password}`;
    try {
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    } catch {
        return fallbackHash(text);
    }
}
const randomSalt = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`);
const encodePassword = async (password: string) => { const salt = randomSalt(); return `${salt}:${await hashWithSalt(salt, password)}`; };
async function passwordMatches(stored: string, password: string) {
    const i = stored.indexOf(':');
    if (i < 0) return false;
    return (await hashWithSalt(stored.slice(0, i), password)) === stored.slice(i + 1);
}

function cleanUsername(raw: string): string | null {
    const u = raw.trim().toLowerCase();
    return /^[a-z0-9_-]{3,16}$/.test(u) ? u : null;
}

const NET_ERROR = 'Could not reach the database. Please try again.';

/** Make this row the active user: set active_user_id and inject its values into game memory. */
function activate(row: UserRow) {
    let tiers: Record<string, number> = {};
    try { tiers = JSON.parse(row.upgrades || '{}') as Record<string, number>; } catch { /* keep empty */ }
    const profile: MetaState = { shards: row.soul_shards, highestLevel: Math.max(1, row.max_level_unlocked), tiers };
    meta.bindUser(profile, async (s) => {
        // Every earn / level / purchase writes straight back to this user's row.
        await Users.update({
            ...row,
            max_level_unlocked: s.highestLevel,
            soul_shards: s.shards,
            upgrades: JSON.stringify(s.tiers),
        });
        row = { ...row, max_level_unlocked: s.highestLevel, soul_shards: s.shards, upgrades: JSON.stringify(s.tiers) };
    });
    store.patch({ active_user_id: row.username });
}

export async function createAccount(rawUser: string, password: string): Promise<AuthResult> {
    const username = cleanUsername(rawUser);
    if (!username) return { ok: false, error: 'Username must be 3-16 letters, numbers, _ or -.' };
    if (password.length < 4) return { ok: false, error: 'Password must be at least 4 characters.' };
    try {
        if (await Users.find(username) || await RundotGameAPI.appStorage.getItem(legacyAccountKey(username))) {
            return { ok: false, error: 'Username taken' };
        }
        const row: UserRow = {
            username,
            password: await encodePassword(password),
            max_level_unlocked: 1,
            soul_shards: 0,
            upgrades: '{}',
        };
        if (!(await Users.insert(row))) return { ok: false, error: 'Username taken' };
        activate(row);
        return { ok: true };
    } catch {
        return { ok: false, error: NET_ERROR };
    }
}

export async function logIn(rawUser: string, password: string): Promise<AuthResult> {
    const bad: AuthResult = { ok: false, error: 'Invalid credentials' };
    const username = cleanUsername(rawUser);
    if (!username || !password) return bad;
    try {
        const row = await Users.find(username);
        if (row) {
            if (!(await passwordMatches(row.password, password))) return bad;
            activate(row);
            return { ok: true };
        }

        // Migrate only after successful verification and a valid legacy save read.
        const rawAccount = await RundotGameAPI.appStorage.getItem(legacyAccountKey(username));
        if (rawAccount === null) return bad;
        const legacy = JSON.parse(rawAccount) as { id: string; salt: string; hash: string };
        if (!legacy || typeof legacy.id !== 'string' || !/^[a-z0-9-]{1,64}$/i.test(legacy.id)
            || typeof legacy.salt !== 'string' || typeof legacy.hash !== 'string') {
            throw new Error('Unreadable legacy account');
        }
        const credential = `${legacy.salt}:${legacy.hash}`;
        if (!(await passwordMatches(credential, password))) return bad;
        const rawProfile = await RundotGameAPI.appStorage.getItem(`profile_${legacy.id}`);
        const profile = rawProfile === null ? null : JSON.parse(rawProfile) as MetaState;
        if (!profile || !validProgress(profile.highestLevel, profile.shards, profile.tiers)) {
            return { ok: false, error: 'Your previous progress could not be loaded. No progress was reset.' };
        }
        const migrated: UserRow = {
            username,
            password: credential,
            max_level_unlocked: profile.highestLevel,
            soul_shards: profile.shards,
            upgrades: JSON.stringify(profile.tiers),
        };
        if (await Users.insert(migrated)) {
            activate(migrated);
            return { ok: true };
        }
        // Another sign-in may have migrated first. Never overwrite that row.
        const latest = await Users.find(username);
        if (!latest || !(await passwordMatches(latest.password, password))) return bad;
        activate(latest);
        return { ok: true };
    } catch {
        return { ok: false, error: NET_ERROR };
    }
}

/** Safe logout: sync unsaved state, then clear the session. Never inserts or resets a row. */
export async function logOut(): Promise<void> {
    try { await meta.flush(); } catch { /* ignore */ }
    meta.unbindUser();
    store.patch({ active_user_id: null });
}
