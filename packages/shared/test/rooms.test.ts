import { describe, it, expect } from 'vitest';
import { ROOM_ALPHABET, makeRoomCode, normalizeRoomCode, parseClientMsg, roomLabel, sanitizeRoomChoice } from '../src';

describe('room codes', () => {
  it('are 5 easy-to-read characters', () => {
    for (let i = 0; i < 200; i++) {
      const c = makeRoomCode();
      expect(c).toHaveLength(5);
      for (const ch of c) expect(ROOM_ALPHABET).toContain(ch);
    }
    expect(ROOM_ALPHABET).not.toMatch(/[01OIL]/);
  });
  it('normalise what people type', () => {
    expect(normalizeRoomCode(' k7qm-2 ')).toBe('K7QM2');
    expect(normalizeRoomCode('K7QM')).toBeNull();
    expect(normalizeRoomCode('K7QM22')).toBeNull();
    expect(normalizeRoomCode('K0QM2')).toBeNull();
    expect(normalizeRoomCode(12345)).toBeNull();
    expect(normalizeRoomCode('x'.repeat(100))).toBeNull();
  });
  it('room choices are validated', () => {
    expect(sanitizeRoomChoice({ k: 'public' })).toEqual({ k: 'public' });
    expect(sanitizeRoomChoice({ k: 'create', extra: 1 })).toEqual({ k: 'create' });
    expect(sanitizeRoomChoice({ k: 'practice' })).toEqual({ k: 'practice' });
    expect(sanitizeRoomChoice({ k: 'code', code: 'abcde' })).toEqual({ k: 'code', code: 'ABCDE' });
    expect(sanitizeRoomChoice({ k: 'code', code: 'abc' })).toBeNull();
    expect(sanitizeRoomChoice('public')).toBeNull();
  });
  it('join carries an optional room; a bad one rejects the message', () => {
    const avatar = { name: 'A', age: 20, gender: 'female' };
    expect(parseClientMsg(JSON.stringify({ t: 'join', avatar }))).not.toHaveProperty('room');
    expect(parseClientMsg(JSON.stringify({ t: 'join', avatar, room: { k: 'code', code: 'k7qm2' } }))).toMatchObject({ room: { k: 'code', code: 'K7QM2' } });
    expect(parseClientMsg(JSON.stringify({ t: 'join', avatar, room: { k: 'code', code: '<b>' } }))).toBeNull();
  });
  it('labels', () => {
    expect(roomLabel({ kind: 'public' })).toBe('Public');
    expect(roomLabel({ kind: 'private', code: 'K7QM2' })).toBe('Room K7QM2');
    expect(roomLabel({ kind: 'practice' })).toBe('Practice');
  });
});
