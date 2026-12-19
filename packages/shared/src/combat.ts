import { Box, COLLIDERS } from './world';
import { wrapPi } from './movement';

export type WeaponKind = 'fists' | 'pistol' | 'smg' | 'shotgun' | 'sniper' | 'water';
export interface WeaponDef {
  label: string;
  /** damage at point-blank range */
  damage: number;
  /** milliseconds between shots */
  rate: number;
  /** how far it reaches, in world units */
  range: number;
  /** half-angle of the aim cone in radians (how forgiving the aim is) */
  spread: number;
  /** share of damage lost at maximum range (0 = none, 0.7 = 70% less at the edge) */
  falloff: number;
  /** keeps firing while the trigger is held */
  auto: boolean;
  /** tracer colour */
  color: string;
}

export const WEAPONS: Record<WeaponKind, WeaponDef> = {
  fists: { label: 'Fists', damage: 12, rate: 450, range: 2.4, spread: 0.6, falloff: 0, auto: false, color: '#c7b79a' },
  pistol: { label: 'Pistol', damage: 18, rate: 350, range: 40, spread: 0.06, falloff: 0.3, auto: false, color: '#e9d8a6' },
  smg: { label: 'SMG', damage: 9, rate: 110, range: 30, spread: 0.1, falloff: 0.4, auto: true, color: '#e9d8a6' },
  shotgun: { label: 'Shotgun', damage: 55, rate: 900, range: 16, spread: 0.22, falloff: 0.7, auto: false, color: '#f0c9a0' },
  sniper: { label: 'Sniper', damage: 75, rate: 1600, range: 100, spread: 0.025, falloff: 0, auto: false, color: '#dfe8f0' },
  water: { label: 'Water blaster', damage: 4, rate: 90, range: 18, spread: 0.12, falloff: 0.2, auto: true, color: '#a9c4cf' },
};
export const WEAPON_KINDS = Object.keys(WEAPONS) as WeaponKind[];
export const isWeapon = (w: unknown): w is WeaponKind => typeof w === 'string' && w in WEAPONS;

export const MAX_HP = 100;
/** Health starts coming back after this long without being hit. */
export const REGEN_DELAY_MS = 6000;
/** Health points regained per second. */
export const REGEN_PER_SEC = 8;
export const RESPAWN_MS = 3000;
/** After spawning you cannot be hurt for a moment. */
export const SPAWN_PROTECT_MS = 2500;
/** How wide a player is for hit tests. A little generous to make up for network lag. */
export const HIT_RADIUS = 0.8;

/** Nobody can shoot or be hurt around the plaza fountain. */
export const SAFE_ZONE = { x: 0, z: 0, r: 13 };
export const inSafeZone = (x: number, z: number): boolean => Math.hypot(x - SAFE_ZONE.x, z - SAFE_ZONE.z) <= SAFE_ZONE.r;

/** Damage after distance fall-off, rounded to a whole number. */
export function damageAt(w: WeaponKind, dist: number): number {
  const d = WEAPONS[w];
  const k = Math.max(0, Math.min(1, dist / d.range));
  return Math.max(1, Math.round(d.damage * (1 - d.falloff * k)));
}

/** Distance along a ray (dx, dz must be a unit vector) to the first wall, or Infinity. 2D slab test. */
export function rayToWall(ax: number, az: number, dx: number, dz: number, maxDist: number, boxes: Box[] = COLLIDERS): number {
  let best = Infinity;
  for (const b of boxes) {
    const minX = b.x - b.w / 2, maxX = b.x + b.w / 2, minZ = b.z - b.d / 2, maxZ = b.z + b.d / 2;
    let t0 = 0, t1 = maxDist;
    if (Math.abs(dx) < 1e-9) { if (ax < minX || ax > maxX) continue; }
    else { let a = (minX - ax) / dx, c = (maxX - ax) / dx; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
    if (Math.abs(dz) < 1e-9) { if (az < minZ || az > maxZ) continue; }
    else { let a = (minZ - az) / dz, c = (maxZ - az) / dz; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); }
    if (t0 <= t1 && t0 < best) best = t0;
  }
  return best;
}

export interface Target { id: string; x: number; z: number }
export interface ShotResult { hit: string | null; dist: number; damage: number }

/**
 * Resolve one shot fired from (x, z) toward yaw (forward = (sin yaw, cos yaw)).
 * Hits the nearest target inside the aim cone and range that is not behind a wall.
 * dist is how far the tracer goes (to the target, a wall, or full range).
 */
export function resolveShot(x: number, z: number, yaw: number, w: WeaponKind, targets: Target[], boxes: Box[] = COLLIDERS): ShotResult {
  const def = WEAPONS[w];
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const wall = rayToWall(x, z, dx, dz, def.range, boxes);
  let best: Target | null = null, bestD = Infinity;
  for (const t of targets) {
    const ex = t.x - x, ez = t.z - z, d = Math.hypot(ex, ez);
    if (d > def.range + HIT_RADIUS || d >= bestD) continue;
    const off = d < 1e-6 ? 0 : Math.abs(wrapPi(Math.atan2(ex, ez) - yaw));
    if (off > def.spread + Math.atan2(HIT_RADIUS, Math.max(d, 0.01))) continue;
    if (rayToWall(x, z, ex / (d || 1), ez / (d || 1), d, boxes) < d - 0.3) continue;   // a wall is in the way
    best = t; bestD = d;
  }
  if (best) return { hit: best.id, dist: bestD, damage: damageAt(w, bestD) };
  return { hit: null, dist: Math.min(def.range, wall), damage: 0 };
}

/** New health after time passes without damage. */
export function regen(hp: number, msSinceHit: number, dtSec: number): number {
  if (hp <= 0 || hp >= MAX_HP || msSinceHit < REGEN_DELAY_MS) return hp;
  return Math.min(MAX_HP, hp + REGEN_PER_SEC * dtSec);
}

/** Fun names for kill streaks. */
export function streakName(n: number): string | null {
  return n === 3 ? 'on a roll' : n === 5 ? 'unstoppable' : n === 8 ? 'legendary' : n > 8 && n % 5 === 0 ? 'beyond legendary' : null;
}
