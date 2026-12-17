import { describe, it, expect } from 'vitest';
import { loadProfile, saveProfile, PROFILE_KEY, Store } from '../src/profile';

const fake = (init: Record<string, string> = {}): Store & { data: Record<string, string> } => {
  const data = { ...init };
  return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
};

describe('profile storage', () => {
  it('creates a random profile with age and gender on first visit and saves it', () => {
    const s = fake();
    const { profile, isNew } = loadProfile(s);
    expect(isNew).toBe(true);
    expect(profile.avatar.age).toBeGreaterThan(0);
    expect(['female', 'male', 'nonbinary']).toContain(profile.avatar.gender);
    expect(s.data[PROFILE_KEY]).toBeDefined();
  });
  it('restores the same profile on the next visit', () => {
    const s = fake();
    const first = loadProfile(s).profile;
    first.avatar.name = 'Edited Name'; first.vehicle = 'bike';
    saveProfile(first, s);
    const again = loadProfile(s);
    expect(again.isNew).toBe(false);
    expect(again.profile).toEqual(first);
  });
  it('recovers from corrupt storage', () => {
    expect(loadProfile(fake({ [PROFILE_KEY]: '{oops' })).isNew).toBe(true);
    expect(loadProfile(fake({ [PROFILE_KEY]: '{"avatar":{"name":"X","age":-4}}' })).profile.avatar.age).toBe(3);
  });
  it('does not crash when storage is unavailable', () => {
    const broken: Store = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadProfile(broken).isNew).toBe(true);
    expect(loadProfile(null).isNew).toBe(true);
  });
  it('ignores unknown vehicles', () => {
    const s = fake({ [PROFILE_KEY]: JSON.stringify({ avatar: { name: 'A' }, vehicle: 'rocket' }) });
    expect(loadProfile(s).profile.vehicle).toBe('walk');
  });
});
