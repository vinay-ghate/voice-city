import { describe, it, expect } from 'vitest';
import { CONNECT_RADIUS, CONNECT_TIMEOUT_MS, ICE_TIMEOUT_MS, DROP_RADIUS, isInitiator, isStuck, parseVoiceSignal, planPeers } from '../src/voicePlan';
import { VOICE_RADIUS } from '@vc/shared';

const me = { x: 0, z: 0 };
describe('planPeers', () => {
  it('connects only to people within the connect radius', () => {
    const plan = planPeers(me, [{ id: 'near', x: 10, z: 0 }, { id: 'far', x: CONNECT_RADIUS + 1, z: 0 }], new Set());
    expect(plan.connect).toEqual(['near']);
    expect(plan.drop).toEqual([]);
  });
  it('keeps a connection between the radii (hysteresis) and drops beyond', () => {
    const between = { id: 'a', x: (CONNECT_RADIUS + DROP_RADIUS) / 2, z: 0 };
    expect(planPeers(me, [between], new Set(['a']))).toEqual({ connect: [], drop: [] });
    expect(planPeers(me, [{ id: 'a', x: DROP_RADIUS + 1, z: 0 }], new Set(['a'])).drop).toEqual(['a']);
  });
  it('drops players who left', () => expect(planPeers(me, [], new Set(['gone'])).drop).toEqual(['gone']));
  it('does not reconnect existing peers', () => expect(planPeers(me, [{ id: 'a', x: 1, z: 1 }], new Set(['a'])).connect).toEqual([]));
  it('voice is always silent outside the voice radius that connections cover', () => {
    expect(CONNECT_RADIUS).toBeGreaterThan(VOICE_RADIUS);
    expect(DROP_RADIUS).toBeGreaterThan(CONNECT_RADIUS);
  });
});
describe('signaling helpers', () => {
  it('exactly one side initiates', () => { expect(isInitiator('a', 'b')).toBe(true); expect(isInitiator('b', 'a')).toBe(false); });
  it('parses valid signals and rejects junk', () => {
    expect(parseVoiceSignal({ k: 'offer', sdp: 'x' })).toEqual({ k: 'offer', sdp: 'x' });
    expect(parseVoiceSignal({ k: 'ice', c: { candidate: 'c' } })).toEqual({ k: 'ice', c: { candidate: 'c' } });
    for (const j of [null, 1, 'x', { k: 'offer' }, { k: 'ice' }, { k: 'bye' }]) expect(parseVoiceSignal(j)).toBeNull();
  });
});

describe('stuck connections', () => {
  it('no answer after a few seconds is retried', () => {
    expect(isStuck('new', CONNECT_TIMEOUT_MS + 1)).toBe(true);
    expect(isStuck('new', 1000)).toBe(false);
  });
  it('a slow but progressing negotiation is NOT cut off early (regression: voice never connected on slow networks)', () => {
    expect(isStuck('connecting', CONNECT_TIMEOUT_MS * 3)).toBe(false);
    expect(isStuck('connecting', ICE_TIMEOUT_MS - 1000)).toBe(false);
    expect(isStuck('connecting', ICE_TIMEOUT_MS + 1)).toBe(true);
  });
  it('failed or dropped connections are retried, connected ones are kept', () => {
    expect(isStuck('failed', CONNECT_TIMEOUT_MS + 1)).toBe(true);
    expect(isStuck('disconnected', CONNECT_TIMEOUT_MS + 1)).toBe(true);
    expect(isStuck('connected', ICE_TIMEOUT_MS * 10)).toBe(false);
  });
});

describe('voice in a private room', () => {
  it('connects to everyone in the room however far, and drops only people who left', () => {
    const others = [{ id: 'a', x: 5, z: 0 }, { id: 'b', x: 180, z: 150 }];
    expect(planPeers(me, others, new Set(), Infinity, Infinity)).toEqual({ connect: ['a', 'b'], drop: [] });
    expect(planPeers(me, others, new Set(['a', 'b', 'gone']), Infinity, Infinity)).toEqual({ connect: [], drop: ['gone'] });
  });
});
