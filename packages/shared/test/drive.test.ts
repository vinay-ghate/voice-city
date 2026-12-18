import { describe, it, expect } from 'vitest';
import { stepDrive, stepMovement, VEHICLES, VEHICLE_KINDS, buildingAt, generateBuildings, COLLIDERS, wrapPi } from '../src/index';

const base = { x: -20, z: -80, ry: 0, speed: 0 };
const run = (kind: keyof typeof VEHICLES, input: { fwd: number; turn: number }, secs: number, s = base) => {
  for (let i = 0; i < secs * 60; i++) s = stepDrive(s, input, VEHICLES[kind], 1 / 60);
  return s;
};

describe('character-relative driving', () => {
  it('forward goes the way the character faces, whatever the camera does', () => {
    const north = run('walk', { fwd: 1, turn: 0 }, 1);
    expect(north.z).toBeGreaterThan(base.z + 2); expect(Math.abs(north.x - base.x)).toBeLessThan(0.01);
    const east = run('walk', { fwd: 1, turn: 0 }, 1, { ...base, ry: Math.PI / 2 });
    expect(east.x).toBeGreaterThan(base.x + 2); expect(Math.abs(east.z - base.z)).toBeLessThan(0.01);
  });
  it('turn left increases the heading, turn right decreases it', () => {
    expect(run('walk', { fwd: 0, turn: 1 }, 0.3).ry).toBeGreaterThan(0.5);
    expect(run('walk', { fwd: 0, turn: -1 }, 0.3).ry).toBeLessThan(-0.5);
  });
  it('turning left while walking forward curves toward the left of the character', () => {
    const s = run('walk', { fwd: 1, turn: 1 }, 0.8);
    expect(s.x).toBeGreaterThan(base.x);                 // facing +z, left is +x
  });
  it('reverse works and is slower than forward', () => {
    const fwd = run('car', { fwd: 1, turn: 0 }, 2), back = run('car', { fwd: -1, turn: 0 }, 2);
    expect(back.z).toBeLessThan(base.z); expect(Math.abs(back.speed)).toBeLessThan(VEHICLES.car.maxSpeed * 0.41);
    expect(Math.abs(back.z - base.z)).toBeLessThan(Math.abs(fwd.z - base.z));
  });
  it('vehicles cannot spin on the spot but walkers can', () => {
    expect(Math.abs(run('car', { fwd: 0, turn: 1 }, 1).ry)).toBeLessThan(0.5);
    expect(Math.abs(wrapPi(run('walk', { fwd: 0, turn: 1 }, 1).ry))).toBeGreaterThan(2);
  });
  it('faster vehicles go further, speed stays within the limit', () => {
    let last = -1;
    for (const k of ['walk', 'skates', 'cycle', 'bike', 'car'] as const) { const d = run(k, { fwd: 1, turn: 0 }, 3).z - base.z; expect(d).toBeGreaterThan(last); last = d; expect(run(k, { fwd: 1, turn: 0 }, 5).speed).toBeLessThanOrEqual(VEHICLES[k].maxSpeed + 1e-6); }
  });
  it('stops when the keys are released and cannot walk through buildings', () => {
    const moving = run('car', { fwd: 1, turn: 0 }, 1);
    expect(run('car', { fwd: 0, turn: 0 }, 4, moving).speed).toBe(0);
    const b = COLLIDERS[0];
    const w = run('walk', { fwd: 1, turn: 0 }, 5, { x: b.x, z: b.z - b.d / 2 - 3, ry: 0, speed: 0 });
    expect(w.z).toBeLessThan(b.z - b.d / 2);
  });
  it('every vehicle has a steering speed, and the camera style (stepMovement) still works', () => {
    for (const k of VEHICLE_KINDS) expect(VEHICLES[k].steer).toBeGreaterThan(0);
    expect(stepMovement(base, { dx: 0, dz: 1 }, VEHICLES.walk, 0.5).z).toBeGreaterThan(base.z);
  });
});

describe('buildingAt (camera inside a building)', () => {
  const b = generateBuildings();
  it('finds the building around a point and nothing on the road', () => {
    const t = b[10];
    expect(buildingAt(t.x, 2, t.z, b)).toBe(10);
    expect(buildingAt(t.x + t.w / 2 + 0.1, 2, t.z, b)).toBe(10);      // inside the margin
    expect(buildingAt(-20, 2, -60, b)).toBe(-1);                       // road
  });
  it('ignores points above the roof', () => { const t = b[10]; expect(buildingAt(t.x, t.h + 3, t.z, b)).toBe(-1); });
});
