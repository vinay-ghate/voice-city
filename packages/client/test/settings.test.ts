import { describe, it, expect } from 'vitest';
import { loadSettings, saveSettings, sanitizeSettings, SETTINGS_KEY, DEFAULT_SETTINGS } from '../src/settings';

const fake = (init: Record<string, string> = {}) => { const d = { ...init }; return { d, getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => { d[k] = v; } }; };

describe('settings', () => {
  it('default to character-relative controls with hints off', () => expect(loadSettings(fake())).toEqual({ controls: 'character', hints: false }));
  it('save and load', () => {
    const s = fake(); saveSettings({ controls: 'camera', hints: true }, s);
    expect(loadSettings(s)).toEqual({ controls: 'camera', hints: true });
  });
  it('repair junk and survive broken storage', () => {
    expect(sanitizeSettings({ controls: 'sideways', hints: 'yes' })).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(fake({ [SETTINGS_KEY]: '{nope' }))).toEqual(DEFAULT_SETTINGS);
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS); expect(() => saveSettings(DEFAULT_SETTINGS, broken)).not.toThrow();
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
  });
});
