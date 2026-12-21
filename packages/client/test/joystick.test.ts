import { describe, it, expect } from 'vitest';
import { JOY_DEAD, JOY_REACH, joyValue } from '../src/input';

describe('joystick sensitivity', () => {
  const radius = 132 * JOY_REACH;   // the phone stick is 132 px wide: about 40 px of thumb travel for full speed
  it('full speed after about 40 px of thumb travel (was 66 px)', () => {
    expect(radius).toBeCloseTo(39.6, 1);
    expect(joyValue(0, -40, radius).y).toBe(-1);
    expect(joyValue(0, -200, radius).y).toBe(-1);            // never more than 1
  });
  it('half way is already more than half speed of the old stick', () => {
    const v = joyValue(0, -20, radius);
    expect(-v.y).toBeGreaterThan(20 / 66);
    expect(-v.y).toBeCloseTo((20 / radius - JOY_DEAD) / (1 - JOY_DEAD), 5);
  });
  it('ignores tiny wobble near the centre', () => {
    expect(joyValue(2, 1, radius)).toEqual({ x: 0, y: 0 });
    expect(joyValue(0, 0, radius)).toEqual({ x: 0, y: 0 });
  });
  it('keeps the direction and a length of at most 1', () => {
    const v = joyValue(30, 30, radius);
    expect(v.x).toBeCloseTo(v.y, 9);
    expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 9);
  });
});
