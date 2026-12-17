import { describe, it, expect } from 'vitest';
import { voiceGain, dist2d, VOICE_RADIUS } from '../src/index';
describe('voiceGain', () => {
  it('is full when close', () => expect(voiceGain(1)).toBe(1));
  it('is zero at and beyond radius', () => { expect(voiceGain(VOICE_RADIUS)).toBe(0); expect(voiceGain(100)).toBe(0); });
  it('decreases with distance', () => expect(voiceGain(5)).toBeGreaterThan(voiceGain(10)));
});
describe('dist2d', () => it('computes distance', () => expect(dist2d(0, 0, 3, 4)).toBe(5)));
