import { describe, it, expect } from 'vitest';
import { generateBuildings, buildingName, facade, SURNAMES, SHOPS, generateAnimals, animalPose, nextCall, resolveCollisions, COLLIDERS, CITY } from '../src/index';

describe('building names', () => {
  it('are Indian-style English names and unique for every building', () => {
    const b = generateBuildings();
    const names = b.map((_, i) => buildingName(i));
    expect(new Set(names).size).toBe(b.length);
    for (const n of names) { expect(SURNAMES.some((s) => n.startsWith(s))).toBe(true); expect(SHOPS.some((s) => n.endsWith(s))).toBe(true); }
    expect(buildingName(0)).toBe(buildingName(0));
  });
  it('use plain English letters only', () => { for (let i = 0; i < 96; i++) expect(buildingName(i)).toMatch(/^[A-Za-z ]+$/); });
});

describe('building facades', () => {
  const b = generateBuildings();
  it('every building has windows, one door and a sign above the door', () => {
    b.forEach((box, i) => {
      const f = facade(box, i);
      expect(f.windows.length).toBeGreaterThan(0);
      expect(f.door.h).toBeGreaterThan(2);
      expect(f.sign.y).toBeGreaterThan(f.door.y + f.door.h / 2);
      expect(f.sign.y + f.sign.h / 2).toBeLessThan(box.h);
      expect(f.sign.x).toBeCloseTo(f.door.x, 5); expect(f.sign.z).toBeCloseTo(f.door.z, 5);
    });
  });
  it('windows sit on the walls, inside the building height, and never on the door', () => {
    b.forEach((box, i) => {
      const f = facade(box, i);
      for (const w of f.windows) {
        expect(w.y + w.h / 2).toBeLessThanOrEqual(box.h);
        const onWall = Math.abs(Math.abs(w.x - box.x) - box.w / 2) < 0.2 || Math.abs(Math.abs(w.z - box.z) - box.d / 2) < 0.2;
        expect(onWall).toBe(true);
        expect(Math.hypot(w.x - f.door.x, w.z - f.door.z) < 0.5 && w.y < 2.4).toBe(false);
      }
    });
  });
  it('the door faces away from the block centre, toward a road', () => {
    b.forEach((box, i) => {
      const f = facade(box, i);
      const bx = Math.round(box.x / 40) * 40, bz = Math.round(box.z / 40) * 40;
      expect(Math.hypot(f.door.x - bx, f.door.z - bz)).toBeGreaterThan(Math.hypot(box.x - bx, box.z - bz));
    });
  });
});

describe('animals', () => {
  const animals = generateAnimals();
  it('are deterministic and cover all four kinds', () => {
    expect(generateAnimals()).toEqual(animals);
    expect(new Set(animals.map((a) => a.kind)).size).toBe(4);
  });
  it('always stay out of buildings and inside the city', () => {
    for (const a of animals) for (let t = 0; t < 600; t += 3.7) {
      const p = animalPose(a, t);
      expect(resolveCollisions(p.x, p.z, 0.4, COLLIDERS).hit).toBe(false);
      expect(Math.abs(p.x)).toBeLessThan(CITY.half); expect(Math.abs(p.z)).toBeLessThan(CITY.half);
    }
  });
  it('move continuously', () => {
    for (const a of animals) { const p = animalPose(a, 10), q = animalPose(a, 10.1); expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeLessThan(0.5); }
  });
  it('call at random-looking but repeatable times, not all at once', () => {
    const calls = animals.map((a) => nextCall(a, 100));
    expect(calls).toEqual(animals.map((a) => nextCall(a, 100)));
    let total = 0, quiet = 0;
    for (const a of animals) for (let t = 0; t < 3000; t += a.period) { const c = nextCall(a, t); total++; if (!c) quiet++; }
    expect(quiet).toBeGreaterThan(0); expect(quiet).toBeLessThan(total);
    const times = animals.map((a) => nextCall(a, 100)?.at).filter(Boolean) as number[];
    expect(new Set(times.map((x) => Math.round(x))).size).toBeGreaterThan(3);
  });
});
