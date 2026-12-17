import { describe, it, expect } from 'vitest';
import { nearby } from '../src/minimap';

describe('minimap nearby', () => {
  const p = (x: number, z: number) => ({ pose: { x, z } });
  it('keeps only players inside the radius', () => {
    const list = [p(0, 0), p(30, 40), p(31, 40), p(-59, 0), p(-61, 0)];
    expect(nearby(list, 0, 0, 50).length).toBe(2);
    expect(nearby(list, 0, 0, 60).length).toBe(4);
  });
  it('is centred on the given point', () => expect(nearby([p(100, 100)], 98, 99, 5)).toHaveLength(1));
});

