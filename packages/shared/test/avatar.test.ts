import { describe, it, expect } from 'vitest';
import { randomAvatar, sanitizeAvatar, heightScale, mulberry32, NAME_MAX } from '../src/index';

describe('avatar', () => {
  it('random avatars are valid and keep age/gender', () => {
    for (let i = 0; i < 50; i++) {
      const a = randomAvatar(mulberry32(i));
      expect(sanitizeAvatar(a)).toEqual(a);
      expect(a.age).toBeGreaterThanOrEqual(6);
    }
  });
  it('sanitize repairs junk input', () => {
    const a = sanitizeAvatar({ name: '  <b>Hi</b>\n', age: 500, gender: 'x', skin: 'red', top: '#ABCDEF' });
    expect(a.name).toBe('bHi/b');
    expect(a.age).toBe(99);
    expect(['female', 'male', 'nonbinary']).toContain(a.gender);
    expect(a.skin).toMatch(/^#[0-9a-f]{6}$/);
    expect(a.top).toBe('#abcdef');
  });
  it('limits name length and falls back for empty names', () => {
    expect(sanitizeAvatar({ name: 'x'.repeat(100) }).name.length).toBe(NAME_MAX);
    expect(sanitizeAvatar({ name: '   ' }).name.length).toBeGreaterThan(0);
    expect(sanitizeAvatar(null).name.length).toBeGreaterThan(0);
  });
  it('height depends on age', () => {
    expect(heightScale(6)).toBeLessThan(heightScale(14));
    expect(heightScale(14)).toBeLessThan(1);
    expect(heightScale(30)).toBe(1);
    expect(heightScale(90)).toBeLessThan(1);
  });
});
