import { describe, it, expect } from 'vitest';
import {
  WEAPONS, WEAPON_KINDS, damageAt, resolveShot, rayToWall, regen, inSafeZone, streakName, isWeapon, parseClientMsg,
  MAX_HP, REGEN_DELAY_MS, SAFE_ZONE, HIT_RADIUS,
} from '../src/index';

const wall = { x: 0, z: 10, w: 20, d: 2, h: 5, c: 0 };      // spans z 9..11
const none: never[] = [];

describe('weapons', () => {
  it('there are six, each with different damage', () => {
    expect(WEAPON_KINDS).toEqual(['fists', 'pistol', 'smg', 'shotgun', 'sniper', 'water']);
    expect(new Set(WEAPON_KINDS.map((w) => WEAPONS[w].damage)).size).toBe(6);
  });
  it('trade-offs make sense: sniper hits hardest and farthest, SMG fires fastest, fists are melee only', () => {
    const by = (k: 'damage' | 'range' | 'rate') => [...WEAPON_KINDS].sort((a, b) => WEAPONS[b][k] - WEAPONS[a][k]);
    expect(by('damage')[0]).toBe('sniper');
    expect(by('range')[0]).toBe('sniper');
    expect(by('rate').at(-1)).toBe('water');           // lowest delay = fastest
    expect(WEAPONS.smg.rate).toBeLessThan(WEAPONS.pistol.rate);
    expect(WEAPONS.fists.range).toBeLessThan(3);
    expect(WEAPONS.smg.auto && WEAPONS.water.auto && !WEAPONS.sniper.auto).toBe(true);
  });
  it('damage falls off with distance, never below 1, and the sniper does not fall off', () => {
    expect(damageAt('shotgun', 0)).toBe(55);
    expect(damageAt('shotgun', 16)).toBe(Math.round(55 * 0.3));
    expect(damageAt('shotgun', 3)).toBeGreaterThan(damageAt('shotgun', 12));
    expect(damageAt('sniper', 90)).toBe(75);
    expect(damageAt('water', 1000)).toBeGreaterThanOrEqual(1);
  });
  it('validates weapon names', () => { expect(isWeapon('smg')).toBe(true); expect(isWeapon('bazooka')).toBe(false); expect(isWeapon(3)).toBe(false); });
});

describe('resolveShot', () => {
  it('hits a target straight ahead and reports the damage', () => {
    const r = resolveShot(0, 0, 0, 'pistol', [{ id: 'b', x: 0, z: 10 }], none);
    expect(r).toEqual({ hit: 'b', dist: 10, damage: damageAt('pistol', 10) });
  });
  it('misses a target behind you or far to the side', () => {
    expect(resolveShot(0, 0, 0, 'pistol', [{ id: 'b', x: 0, z: -10 }], none).hit).toBeNull();
    expect(resolveShot(0, 0, 0, 'pistol', [{ id: 'b', x: 8, z: 10 }], none).hit).toBeNull();
  });
  it('the aim cone is wider for the shotgun than for the sniper', () => {
    const t = [{ id: 'b', x: 2.5, z: 10 }];
    expect(resolveShot(0, 0, 0, 'shotgun', t, none).hit).toBe('b');
    expect(resolveShot(0, 0, 0, 'sniper', t, none).hit).toBeNull();
  });
  it('respects range, fists only reach close', () => {
    expect(resolveShot(0, 0, 0, 'fists', [{ id: 'b', x: 0, z: 2 }], none).hit).toBe('b');
    expect(resolveShot(0, 0, 0, 'fists', [{ id: 'b', x: 0, z: 5 }], none).hit).toBeNull();
    expect(resolveShot(0, 0, 0, 'shotgun', [{ id: 'b', x: 0, z: 16 + HIT_RADIUS + 0.5 }], none).hit).toBeNull();
  });
  it('hits the nearest of several targets in line', () => {
    expect(resolveShot(0, 0, 0, 'sniper', [{ id: 'far', x: 0, z: 30 }, { id: 'near', x: 0, z: 12 }], none).hit).toBe('near');
  });
  it('walls block shots, and the tracer stops at the wall', () => {
    const r = resolveShot(0, 0, 0, 'sniper', [{ id: 'b', x: 0, z: 20 }], [wall]);
    expect(r.hit).toBeNull();
    expect(r.dist).toBeCloseTo(9, 5);
  });
  it('a miss into open space travels the full range', () => expect(resolveShot(0, 0, 1, 'pistol', [], none).dist).toBe(40));
});

describe('rayToWall', () => {
  it('finds the distance to the near face and ignores walls behind or beside', () => {
    expect(rayToWall(0, 0, 0, 1, 50, [wall])).toBeCloseTo(9);
    expect(rayToWall(0, 0, 0, -1, 50, [wall])).toBe(Infinity);
    expect(rayToWall(30, 0, 0, 1, 50, [wall])).toBe(Infinity);
    expect(rayToWall(0, 0, 0, 1, 5, [wall])).toBe(Infinity);         // beyond max distance
  });
});

describe('health regeneration', () => {
  it('waits after a hit, then heals slowly up to the maximum', () => {
    expect(regen(50, REGEN_DELAY_MS - 1, 1)).toBe(50);
    expect(regen(50, REGEN_DELAY_MS, 1)).toBeGreaterThan(50);
    expect(regen(50, REGEN_DELAY_MS, 1)).toBeLessThan(60);
    expect(regen(98, REGEN_DELAY_MS, 10)).toBe(MAX_HP);
  });
  it('does nothing for knocked-out players', () => expect(regen(0, 1e9, 1)).toBe(0));
});

describe('safe zone and streaks', () => {
  it('covers the plaza around the fountain only', () => {
    expect(inSafeZone(0, 0)).toBe(true);
    expect(inSafeZone(SAFE_ZONE.r - 0.1, 0)).toBe(true);
    expect(inSafeZone(SAFE_ZONE.r + 0.5, 0)).toBe(false);
    expect(inSafeZone(-20, -60)).toBe(false);
  });
  it('names streaks at 3, 5 and 8 kills', () => {
    expect(streakName(2)).toBeNull();
    expect(streakName(3)).toBe('on a roll'); expect(streakName(5)).toBe('unstoppable'); expect(streakName(8)).toBe('legendary');
  });
});

describe('protocol', () => {
  it('accepts valid weapon and shoot messages and rejects junk', () => {
    expect(parseClientMsg('{"t":"weapon","w":"shotgun"}')).toEqual({ t: 'weapon', w: 'shotgun' });
    expect(parseClientMsg('{"t":"weapon","w":"nuke"}')).toBeNull();
    expect(parseClientMsg('{"t":"shoot","yaw":1.5}')).toEqual({ t: 'shoot', yaw: 1.5 });
    expect(parseClientMsg('{"t":"shoot","yaw":"left"}')).toBeNull();
    expect(parseClientMsg('{"t":"shoot","yaw":1e9}')).toBeNull();
  });
});
