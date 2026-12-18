import { VOICE_RADIUS } from '@vc/shared';

/** Start a connection well before someone is in earshot, so voice is ready the moment they are in range. */
export const CONNECT_RADIUS = VOICE_RADIUS + 12;
/** Close it only when they are this far, so people at the edge do not flap. */
export const DROP_RADIUS = VOICE_RADIUS + 20;

export interface Located { id: string; x: number; z: number }

/** Decide which peer connections to open and close. Pure, so it is unit tested. */
export function planPeers(me: { x: number; z: number }, others: Located[], connected: ReadonlySet<string>): { connect: string[]; drop: string[] } {
  const connect: string[] = [];
  const drop: string[] = [];
  const present = new Set<string>();
  for (const o of others) {
    present.add(o.id);
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    if (!connected.has(o.id) && d <= CONNECT_RADIUS) connect.push(o.id);
    else if (connected.has(o.id) && d > DROP_RADIUS) drop.push(o.id);
  }
  for (const id of connected) if (!present.has(id)) drop.push(id);
  return { connect, drop };
}

/** Exactly one side of a pair sends the offer. */
export const isInitiator = (selfId: string, otherId: string): boolean => selfId < otherId;

export type VoiceSignal = { k: 'offer' | 'answer'; sdp: string } | { k: 'ice'; c: RTCIceCandidateInit };
export function parseVoiceSignal(d: unknown): VoiceSignal | null {
  if (!d || typeof d !== 'object') return null;
  const o = d as Record<string, unknown>;
  if ((o.k === 'offer' || o.k === 'answer') && typeof o.sdp === 'string') return { k: o.k, sdp: o.sdp };
  if (o.k === 'ice' && o.c && typeof o.c === 'object') return { k: 'ice', c: o.c as RTCIceCandidateInit };
  return null;
}


/** A connection that is not up after this long is dropped and tried again (for example if the other side ignored our offer). */
export const CONNECT_TIMEOUT_MS = 6000;
export const isStuck = (state: string, ageMs: number): boolean => state !== 'connected' && ageMs > CONNECT_TIMEOUT_MS;
