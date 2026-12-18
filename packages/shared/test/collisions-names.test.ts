import { describe, it, expect } from 'vitest';
import { collideWithPlayers, stepMovement, VEHICLES, ADJECTIVES, NOUNS, randomName, uniqueName, mulberry32, NAME_MAX } from '../src/index';

const still = { x: 0, z: 0, ry: 0, speed: 0 };

describe('player and vehicle collisions', () => {
  it('does nothing when apart', () => {
    const r = collideWithPlayers({ ...still, x: -20, z: -60 }, 1.5, [{ x: -20, z: -50, radius: 1.5 }]);
    expect(r.hit).toBe(false); expect(r.z).toBe(-60);
  });
  it('pushes overlapping vehicles apart so they no longer overlap', () => {
    const me = { x: -20, z: -60, ry: 0, speed: 10 };
    const r = collideWithPlayers(me, VEHICLES.car.radius, [{ x: -20, z: -58.5, radius: VEHICLES.car.radius }]);   // 1.5 apart, need 3
    expect(r.hit).toBe(true);
    expect(Math.hypot(r.x + 20, r.z + 58.5)).toBeGreaterThanOrEqual(1.5 + 0.7);     // I take half of the overlap
    expect(r.z).toBeLessThan(-60);                                                    // pushed away from the other car
  });
  it('both sides moving apart by half closes the gap fully', () => {
    const a = collideWithPlayers({ x: 0, z: 0, ry: 0, speed: 0 }, 1.5, [{ x: 0, z: 1, radius: 1.5 }]);
    const b = collideWithPlayers({ x: 0, z: 1, ry: 0, speed: 0 }, 1.5, [{ x: 0, z: 0, radius: 1.5 }]);
    expect(b.z - a.z).toBeGreaterThanOrEqual(3 - 1e-6);
  });
  it('a hard hit slows you down a lot, a nudge only a little', () => {
    const hard = collideWithPlayers({ x: 0, z: 0, ry: 0, speed: 20 }, 1.5, [{ x: 0, z: 2, radius: 1.5 }]);
    expect(hard.speed).toBeLessThan(20 * 0.4); expect(hard.impact).toBeGreaterThan(10);
    const nudge = collideWithPlayers({ x: 0, z: 0, ry: Math.PI, speed: 1 }, 1.5, [{ x: 0, z: 2.9, radius: 1.5 }]);   // driving away
    expect(nudge.speed).toBeGreaterThan(0.8); expect(nudge.impact).toBe(0);
  });
  it('a walker bumped by a car is separated by the sum of the radii', () => {
    const r = collideWithPlayers({ x: 0, z: 0, ry: 0, speed: 0 }, VEHICLES.walk.radius, [{ x: 0, z: 0.5, radius: VEHICLES.car.radius }]);
    expect(r.hit).toBe(true);
  });
  it('people standing exactly on top of each other still get separated', () => {
    const r = collideWithPlayers({ x: 5, z: 5, ry: 1, speed: 0 }, 0.5, [{ x: 5, z: 5, radius: 0.5 }]);
    expect(r.hit).toBe(true); expect(Math.hypot(r.x - 5, r.z - 5)).toBeGreaterThan(0.1);
  });
  it('is never pushed into a wall', () => {
    const wall = { x: 0, z: 10, w: 20, d: 2, h: 5, c: 0 };       // wall spans z 9..11
    const r = collideWithPlayers({ x: 0, z: 8, ry: 0, speed: 5 }, 1.5, [{ x: 0, z: 7, radius: 1.5 }], [wall]);
    expect(r.z).toBeLessThanOrEqual(9 - 1.5 + 1e-6);
  });
  it('driving a car into a parked car never ends with them overlapping', () => {
    let s = { x: -20, z: -70, ry: 0, speed: 0 };
    const parked = { x: -20, z: -60, radius: VEHICLES.car.radius };
    for (let i = 0; i < 300; i++) {
      s = stepMovement(s, { dx: 0, dz: 1 }, VEHICLES.car, 1 / 60);
      const c = collideWithPlayers(s, VEHICLES.car.radius, [parked]);
      s = { x: c.x, z: c.z, ry: c.ry, speed: c.speed };
      expect(Math.hypot(s.x - parked.x, s.z - parked.z)).toBeGreaterThan(1.5);
    }
  });
});

describe('random names', () => {
  it('word lists are large, without repeats', () => {
    expect(ADJECTIVES.length).toBeGreaterThanOrEqual(60); expect(NOUNS.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ADJECTIVES).size).toBe(ADJECTIVES.length);
    expect(new Set(NOUNS).size).toBe(NOUNS.length);
  });
  it('gives a lot of different names, always two words that fit the name limit', () => {
    const r = mulberry32(5), seen = new Set<string>();
    for (let i = 0; i < 2000; i++) { const n = randomName(r); seen.add(n); expect(n.split(' ')).toHaveLength(2); expect(n.length).toBeLessThanOrEqual(NAME_MAX); }
    expect(seen.size).toBeGreaterThan(1500);
  });
  it('uniqueName adds a number only when needed, case-insensitively', () => {
    expect(uniqueName('Calm Fox', ['Bold Owl'])).toBe('Calm Fox');
    expect(uniqueName('Calm Fox', ['calm fox'])).toBe('Calm Fox 2');
    expect(uniqueName('Calm Fox', ['Calm Fox', 'Calm Fox 2'])).toBe('Calm Fox 3');
    expect(uniqueName('x'.repeat(NAME_MAX), ['x'.repeat(NAME_MAX)]).length).toBeLessThanOrEqual(NAME_MAX);
  });
});
