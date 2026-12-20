/**
 * Rooms: separate copies of the city. Everyone starts in the public city; a private room is joined with a short
 * code; practice is a room of your own with bots.
 */
export type RoomKind = 'public' | 'private' | 'practice';
export interface RoomInfo { kind: RoomKind; code?: string }
/** What a client asks for when it joins. */
export type RoomChoice = { k: 'public' } | { k: 'create' } | { k: 'code'; code: string } | { k: 'practice' };

export const ROOM_CODE_LEN = 5;
/** No 0/O, 1/I/L, so codes are easy to read aloud and type. */
export const ROOM_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Most private rooms the server keeps at once. */
export const MAX_PRIVATE_ROOMS = 300;
/** Most people in one private room. */
export const PRIVATE_ROOM_MAX = 24;
/** An empty private room is kept this long, so people can reconnect or come back. */
export const ROOM_EMPTY_GRACE_MS = 5 * 60_000;
/** Least time between two room switches by one connection (the first join does not count). */
export const ROOM_SWITCH_GAP_MS = 800;
/** Wrong room codes allowed per connection per minute, so codes cannot be guessed by trying them all. */
export const ROOM_CODE_TRIES_PER_MIN = 8;

export function makeRoomCode(rng: () => number = Math.random): string {
  let s = '';
  for (let i = 0; i < ROOM_CODE_LEN; i++) s += ROOM_ALPHABET[Math.floor(rng() * ROOM_ALPHABET.length) % ROOM_ALPHABET.length];
  return s;
}

/** Clean what a person typed (" k7qm-2 " -> "K7QM2"). Returns null if it cannot be a room code. */
export function normalizeRoomCode(v: unknown): string | null {
  if (typeof v !== 'string' || v.length > 20) return null;
  const s = v.toUpperCase().replace(/[\s-]/g, '');
  if (s.length !== ROOM_CODE_LEN) return null;
  for (const ch of s) if (!ROOM_ALPHABET.includes(ch)) return null;
  return s;
}

export function sanitizeRoomChoice(v: unknown): RoomChoice | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  switch (o.k) {
    case 'public': case 'create': case 'practice': return { k: o.k };
    case 'code': { const code = normalizeRoomCode(o.code); return code ? { k: 'code', code } : null; }
    default: return null;
  }
}

/** Short label for the room button. */
export function roomLabel(r: RoomInfo): string {
  return r.kind === 'public' ? 'Public' : r.kind === 'practice' ? 'Practice' : `Room ${r.code ?? ''}`.trim();
}
