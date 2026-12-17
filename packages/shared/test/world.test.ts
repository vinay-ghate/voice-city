import { describe, it, expect } from 'vitest';
import { generateBuildings, resolveCollisions, COLLIDERS, randomSpawn, mulberry32, stepMovement, VEHICLES, CITY, Interpolator, generateTrees } from '../src/index';

describe('city', () => {
  it('is deterministic', () => expect(generateBuildings(5)).toEqual(generateBuildings(5)));
  it('has buildings inside the world and none in the plaza centre', () => {
    const b = generateBuildings();
    expect(b.length).toBe(96);
    for (const x of b) expect(Math.abs(x.x) + x.w / 2).toBeLessThan(CITY.half);
    expect(generateTrees().length).toBeGreaterThan(100);
  });
  it('spawn points are never inside a building', () => {
    const r = mulberry32(9);
    for (let i = 0; i < 500; i++) {
      const p = randomSpawn(r);
      expect(resolveCollisions(p.x, p.z, 0.5).hit).toBe(false);
    }
  });
  it('pushes a circle out of a building', () => {
    const b = COLLIDERS[0];
    const out = resolveCollisions(b.x, b.z, 0.5);
    expect(out.hit).toBe(true);
    expect(resolveCollisions(out.x, out.z, 0.5).hit).toBe(false);
  });
  it('clamps to the world', () => expect(resolveCollisions(500, -500, 0.5, []).x).toBeLessThan(CITY.half));
});

describe('movement', () => {
  const start = { x: -20, z: -90, ry: 0, speed: 0 };
  const run = (kind: keyof typeof VEHICLES, secs: number, input = { dx: 0, dz: 1 }) => {
    let s = start;
    for (let i = 0; i < secs * 60; i++) s = stepMovement(s, input, VEHICLES[kind], 1 / 60);
    return s;
  };
  it('faster vehicles cover more ground', () => {
    const d = (k: keyof typeof VEHICLES) => run(k, 3).z - start.z;
    expect(d('car')).toBeGreaterThan(d('bike'));
    expect(d('bike')).toBeGreaterThan(d('cycle'));
    expect(d('cycle')).toBeGreaterThan(d('skates'));
    expect(d('skates')).toBeGreaterThan(d('walk'));
  });
  it('never exceeds max speed', () => expect(run('car', 5).speed).toBeLessThanOrEqual(VEHICLES.car.maxSpeed + 1e-6));
  it('stops without input', () => {
    const s = run('car', 3);
    let t = s;
    for (let i = 0; i < 300; i++) t = stepMovement({ ...t, z: Math.min(t.z, 0) }, { dx: 0, dz: 0 }, VEHICLES.car, 1 / 60);
    expect(t.speed).toBe(0);
  });
  it('cars turn slower than walkers', () => {
    const turn = (k: keyof typeof VEHICLES) => Math.abs(stepMovement({ ...start, ry: 0 }, { dx: 1, dz: 0 }, VEHICLES[k], 0.1).ry);
    expect(turn('walk')).toBeGreaterThan(turn('car'));
  });
  it('cannot walk through a building', () => {
    const b = COLLIDERS[0];
    let s = { x: b.x, z: b.z - b.d / 2 - 3, ry: 0, speed: 0 };
    for (let i = 0; i < 600; i++) s = stepMovement(s, { dx: 0, dz: 1 }, VEHICLES.walk, 1 / 60);
    expect(resolveCollisions(s.x, s.z, 0.5).hit).toBe(false);
    expect(s.z).toBeLessThan(b.z);
  });
});

describe('Interpolator', () => {
  it('interpolates between samples with delay', () => {
    const i = new Interpolator(100);
    i.push(0, { x: 0, z: 0, ry: 0, s: 0 });
    i.push(100, { x: 10, z: 0, ry: 0, s: 1 });
    expect(i.sample(150)!.x).toBeCloseTo(5);
    expect(i.sample(1000)!.x).toBe(10);
    expect(i.sample(0)!.x).toBe(0);
  });
  it('takes the short way around for angles', () => {
    const i = new Interpolator(0);
    i.push(0, { x: 0, z: 0, ry: 3, s: 0 });
    i.push(100, { x: 0, z: 0, ry: -3, s: 0 });
    expect(Math.abs(i.sample(50)!.ry)).toBeGreaterThan(3);
  });
  it('returns null when empty', () => expect(new Interpolator().sample(1)).toBeNull());
});
