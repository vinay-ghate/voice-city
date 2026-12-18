import { describe, it, expect } from 'vitest';
import { buildVehicle } from '../src/models';
import { VEHICLE_KINDS } from '@vc/shared';

describe('vehicles have wheels', () => {
  const wheels: Record<string, number> = { walk: 0, skates: 0, cycle: 2, bike: 2, car: 4 };
  for (const k of VEHICLE_KINDS) {
    it(`${k}: ${wheels[k]} wheel meshes are part of the model`, () => {
      const v = buildVehicle(k);
      expect(v.wheels.length).toBe(wheels[k]);
      for (const w of v.wheels) {
        expect(v.group.children).toContain(w.mesh);       // regression: wheels were built but never added
        expect(w.mesh.position.y).toBeCloseTo(w.r, 1);    // resting on the ground
      }
    });
  }
  it('a car sits on four wheels at the corners', () => {
    const xs = buildVehicle('car').wheels.map((w) => Math.round(w.mesh.position.x * 10) / 10).sort();
    expect(xs).toEqual([-0.9, -0.9, 0.9, 0.9]);
  });
});
