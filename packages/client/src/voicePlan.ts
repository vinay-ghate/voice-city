import { VOICE_RADIUS } from '@vc/shared';

/** Start a connection well before someone is in earshot, so voice is ready the moment they are in range. */
export const CONNECT_RADIUS = VOICE_RADIUS + 12;
/** Close it only when they are this far, so people at the edge do not flap. */
export const DROP_RADIUS = VOICE_RADIUS + 20;

export interface Located { id: string; x: number; z: number }

/** Decide which peer connections to open and close. Pure, so it is unit tested. */
/** In a private room the radii are Infinity: connect to everyone in the room, drop only those who leave. */
export function planPeers(me: { x: number; z: number }, others: Located[], connected: ReadonlySet<string>, connectRadius = CONNECT_RADIUS, dropRadius = DROP_RADIUS): { connect: string[]; drop: string[] } {
  const connect: string[] = [];
  const drop: string[] = [];
  const present = new Set<string>();
  for (const o of others) {
    present.add(o.id);
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    if (!connected.has(o.id) && d <= connectRadius) connect.push(o.id);
    else if (connected.has(o.id) && d > dropRadius) drop.push(o.id);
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


/** No answer at all (for example the other side ignored our offer): try again after this long. */
export const CONNECT_TIMEOUT_MS = 6000;
/** Real networks (mobile, strict NAT) can need a while to find a working path, so negotiating gets much longer. */
export const ICE_TIMEOUT_MS = 30000;
export const isStuck = (state: string, ageMs: number): boolean =>
  state === 'connected' ? false : state === 'connecting' ? ageMs > ICE_TIMEOUT_MS : ageMs > CONNECT_TIMEOUT_MS;
