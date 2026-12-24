/** Single source of truth for tower combat numbers. Gameplay AND the INFO panel read from here. */
export type TowerKindId = 'tombstone' | 'skeleton' | 'banshee' | 'catapult' | 'werewolf';

export interface TowerStat {
    damage: number;          // damage per hit
    fireRate: number;        // seconds between attacks (0 = passive)
    range: number;           // tiles
    slowMultiplier?: number; // fraction of speed removed from enemies in range (0.4 = 40% slower)
    splashRadius?: number;   // tiles
}

export const TOWER_STATS: Record<TowerKindId, TowerStat> = {
    tombstone: { damage: 0, fireRate: 0, range: 0 },
    skeleton: { damage: 15, fireRate: 0.5, range: 2.5 },
    banshee: { damage: 0, fireRate: 0, range: 2.2, slowMultiplier: 0.4 },
    catapult: { damage: 80, fireRate: 3.0, range: 4, splashRadius: 2 },
    werewolf: { damage: 45, fireRate: 0.8, range: 1.5 },
};

import { catapultSplashBonus, skeletonCritChance } from '../state/meta.ts';

/** Catapult splash radius in tiles, including the Gourde Shrapnel upgrade. */
export const catapultSplash = () => (TOWER_STATS.catapult.splashRadius ?? 0) + catapultSplashBonus();

export interface TowerDescription { damage: string; fireRate: string; special: string[] }

export function describeTower(kind: TowerKindId): TowerDescription {
    const s = TOWER_STATS[kind];
    const special: string[] = [];
    if (s.range > 0) special.push(`Range ${s.range} tiles`);
    if (s.slowMultiplier) special.push(`Slows enemies by ${Math.round(s.slowMultiplier * 100)}%`);
    if (s.splashRadius) special.push(`Splash radius ${catapultSplash()} tiles`);
    if (kind === 'skeleton' && skeletonCritChance() > 0) special.push(`${Math.round(skeletonCritChance() * 100)}% chance of 2x damage`);
    if (kind === 'werewolf') special.push('Bites a Vlogger into a Minion');
    if (kind === 'tombstone') special.push('Blocks the enemy path');
    return {
        damage: s.damage > 0 ? String(s.damage) : 'None',
        fireRate: s.fireRate > 0 ? `${s.fireRate}s` : 'Passive',
        special,
    };
}
