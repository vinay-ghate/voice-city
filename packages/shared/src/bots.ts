import { WEAPONS, WeaponKind, inSafeZone, rayToWall, SAFE_ZONE } from './combat';
import { VehicleDef, VEHICLES } from './vehicles';
import { randomSpawn } from './world';
import { wrapPi } from './movement';

/**
 * Practice mode: bots that hunt you in a room of your own. They get harder with every 10 bots you knock out: more of them, faster,
 * quicker to react, better aim, stronger guns, and they take less damage.
 */
/** Knock out this many bots to reach the next level. */
export const PRACTICE_KILLS_PER_LEVEL = 10;
export const PRACTICE_MAX_LEVEL = 10;
/** Most practice rooms at once (each runs its own bots on the server). */
export const MAX_PRACTICE_ROOMS = 60;

export interface PracticeSpec {
  level: number;
  /** how many bots are out at once */
  bots: number;
  /** walking speed */
  speed: number;
  /** largest aim mistake in radians */
  aimError: number;
  /** how long a bot needs to react after it first sees you */
  reactMs: number;
  /** time between shots = weapon rate x this */
  fireMul: number;
  /** damage a bot deals = weapon damage x this */
  damageMul: number;
  /** damage a bot takes = your damage x this (lower = tougher bot) */
  armor: number;
  /** weapons the bots may carry */
  weapons: WeaponKind[];
  /** side-steps while shooting */
  strafe: boolean;
  /** backs off to heal when hurt */
  retreat: boolean;
}

/** Level 1 at the start, one more per PRACTICE_KILLS_PER_LEVEL knock-outs, up to PRACTICE_MAX_LEVEL. */
export function practiceLevel(kills: number, perLevel = PRACTICE_KILLS_PER_LEVEL): number {
  return Math.max(1, Math.min(PRACTICE_MAX_LEVEL, 1 + Math.floor(Math.max(0, kills) / Math.max(1, perLevel))));
}

/** Total knock-outs needed for the next level, or 0 at the top level. */
export function killsForNextLevel(level: number, perLevel = PRACTICE_KILLS_PER_LEVEL): number {
  return level >= PRACTICE_MAX_LEVEL ? 0 : level * Math.max(1, perLevel);
}

export function practiceSpec(level: number): PracticeSpec {
  const l = Math.max(1, Math.min(PRACTICE_MAX_LEVEL, Math.floor(level)));
  const k = l - 1;
  const weapons: WeaponKind[] = ['pistol'];
  if (l >= 2) weapons.push('smg');
  if (l >= 3) weapons.push('shotgun');
  if (l >= 5) weapons.push('sniper');
  return {
    level: l,
    bots: Math.min(6, 1 + Math.ceil(l / 2)),
    speed: Math.round((3.2 + 0.3 * k) * 100) / 100,
    aimError: Math.round(Math.max(0.03, 0.3 - 0.03 * k) * 1000) / 1000,
    reactMs: Math.max(150, 900 - 80 * k),
    fireMul: Math.round(Math.max(1, 2.2 - 0.15 * k) * 100) / 100,
    damageMul: Math.round((0.3 + 0.04 * k) * 100) / 100,   // bot bullets are weak: 30% of normal at level 1, 66% at 10
    armor: Math.round((1.2 - 0.06 * k) * 100) / 100,
    weapons,
    strafe: l >= 2,
    retreat: l >= 4,
  };
}

/** Walking for a bot at its level's speed. */
export function botVehicle(spec: PracticeSpec): VehicleDef {
  return { ...VEHICLES.walk, maxSpeed: spec.speed };
}

/** What a bot remembers between ticks. */
export interface BotMemory {
  /** wander point when it has nobody to hunt */
  wx: number; wz: number;
  /** strafe side, +1 or -1, and when to switch */
  side: number; sideUntil: number;
  /** when it first saw the target this time, or -1 */
  seenAt: number;
  lastShot: number;
  /** progress check to get unstuck from walls */
  checkAt: number; checkX: number; checkZ: number; detourUntil: number; detourYaw: number;
  /** it tried to move last time (standing still on purpose is not being stuck) */
  wanted: boolean;
}

export function newBotMemory(x: number, z: number): BotMemory {
  return { wx: x, wz: z, side: 1, sideUntil: 0, seenAt: -1, lastShot: -1e9, checkAt: 0, checkX: x, checkZ: z, detourUntil: 0, detourYaw: 0, wanted: false };
}

export interface BotSelf { x: number; z: number; hp: number; w: WeaponKind }
export interface BotTarget { x: number; z: number; alive: boolean }
/** face: it is looking at its target (turn the body that way); yaw is where it looks or shoots */
export interface BotDecision { dx: number; dz: number; shoot: boolean; yaw: number; face: boolean }

/** The distance a bot likes to keep with each weapon. */
export function preferredRange(w: WeaponKind): number {
  return w === 'fists' ? 1.6 : w === 'shotgun' ? 8 : w === 'sniper' ? 32 : Math.min(18, WEAPONS[w].range * 0.55);
}

/** Can a bullet fly straight from a to b without hitting a building? */
export function lineOfSight(ax: number, az: number, bx: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az);
  if (d < 0.5) return true;
  return rayToWall(ax, az, (bx - ax) / d, (bz - az) / d, d) >= d - 0.3;
}

/**
 * One thinking step for a bot (pure: the result depends only on the inputs and rng; memory is updated in place).
 * Hunts the target when it is out of the safe zone: walks around buildings, keeps its weapon's distance, side-steps
 * and backs off when hurt (higher levels), and shoots after a reaction delay with an aim mistake that shrinks per level.
 */
export function botThink(me: BotSelf, mem: BotMemory, target: BotTarget | null, spec: PracticeSpec, now: number, rng: () => number): BotDecision {
  const out: BotDecision = { dx: 0, dz: 0, shoot: false, yaw: 0, face: false };
  const hunting = !!target && target.alive && !inSafeZone(target.x, target.z);

  // unstuck: if it barely moved for a while, walk a random way for a moment
  if (now >= mem.checkAt) {
    const moved = Math.hypot(me.x - mem.checkX, me.z - mem.checkZ);
    if (mem.checkAt > 0 && mem.wanted && moved < 0.6 && now >= mem.detourUntil) { mem.detourUntil = now + 900; mem.detourYaw = rng() * Math.PI * 2; }
    mem.checkAt = now + 1200; mem.checkX = me.x; mem.checkZ = me.z;
  }

  let dirYaw: number | null = null;
  if (!hunting) {
    mem.seenAt = -1;
    if (Math.hypot(mem.wx - me.x, mem.wz - me.z) < 3) { const p = randomSpawn(rng); mem.wx = p.x; mem.wz = p.z; }
    dirYaw = Math.atan2(mem.wx - me.x, mem.wz - me.z);
  } else {
    const t = target!;
    const ex = t.x - me.x, ez = t.z - me.z, d = Math.hypot(ex, ez);
    const toward = Math.atan2(ex, ez);
    out.yaw = toward;
    if (lineOfSight(me.x, me.z, t.x, t.z)) {
      if (mem.seenAt < 0) mem.seenAt = now;
      out.face = true;
      const pref = preferredRange(me.w);
      let radial = d > pref + 2 ? 1 : d < pref - 2 ? -1 : 0;
      if (spec.retreat && me.hp < 30) radial = -1;
      let tangent = 0;
      if (spec.strafe) {
        if (now >= mem.sideUntil) { mem.side = rng() < 0.5 ? -1 : 1; mem.sideUntil = now + 900 + rng() * 1500; }
        tangent = mem.side * 0.8;
      }
      // forward = (sin yaw, cos yaw); right of it = (cos yaw, -sin yaw)
      const fx = Math.sin(toward), fz = Math.cos(toward);
      out.dx = fx * radial + fz * tangent; out.dz = fz * radial - fx * tangent;
      const def = WEAPONS[me.w];
      if (now - mem.seenAt >= spec.reactMs && d <= def.range && now - mem.lastShot >= def.rate * spec.fireMul && !inSafeZone(me.x, me.z)) {
        out.shoot = true; mem.lastShot = now;
        out.yaw = toward + (rng() * 2 - 1) * spec.aimError;
      }
    } else {
      mem.seenAt = -1;
      dirYaw = toward;
    }
  }
  if (dirYaw !== null) {
    // steer around a building in the way: try the direct line, then wider angles to each side
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const y = dirYaw + off;
      if (rayToWall(me.x, me.z, Math.sin(y), Math.cos(y), 3.5) > 3.4) { dirYaw = y; break; }
    }
    out.dx = Math.sin(dirYaw); out.dz = Math.cos(dirYaw);
  }
  mem.wanted = out.dx !== 0 || out.dz !== 0;
  if (now < mem.detourUntil) { out.dx = Math.sin(mem.detourYaw); out.dz = Math.cos(mem.detourYaw); }
  // never walk into the safe zone: turn the step outward instead
  const nx = me.x + out.dx * 2, nz = me.z + out.dz * 2;
  if ((out.dx || out.dz) && inSafeZone(nx, nz)) {
    const ax = me.x - SAFE_ZONE.x, az = me.z - SAFE_ZONE.z, a = Math.hypot(ax, az) || 1;
    out.dx = ax / a; out.dz = az / a;
  }
  out.yaw = wrapPi(out.yaw);
  return out;
}

/** A spawn point for a bot: on a road, outside the safe zone, and not right next to the player. */
export function botSpawn(rng: () => number, avoid: { x: number; z: number } | null, minDist = 30): { x: number; z: number } {
  let best = randomSpawn(rng);
  for (let i = 0; i < 20; i++) {
    const p = randomSpawn(rng);
    if (inSafeZone(p.x, p.z)) continue;
    if (!avoid || Math.hypot(p.x - avoid.x, p.z - avoid.z) >= minDist) return p;
    best = p;
  }
  return best;
}
