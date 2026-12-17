import { AvatarConfig, sanitizeAvatar } from './avatar';
import { VehicleKind, isVehicle } from './vehicles';
import { CITY } from './world';
import type { LudoState } from './ludo';
import type { TagView } from './tag';

export interface PlayerState { x: number; z: number; ry: number; v: VehicleKind; s: number }
export interface PlayerInfo { id: string; avatar: AvatarConfig; state: PlayerState }
export type GameKind = 'tag' | 'ludo';
export const GAME_MAX: Record<GameKind, number> = { tag: 8, ludo: 4 };
export const GAME_MIN: Record<GameKind, number> = { tag: 2, ludo: 2 };

export interface GameView {
  id: string; kind: GameKind; status: 'lobby' | 'playing' | 'ended'; host: string;
  players: { id: string; name: string }[]; max: number; tag?: TagView; ludo?: LudoState;
}
export type GameAction =
  | { k: 'create'; kind: GameKind } | { k: 'join'; id: string } | { k: 'leave' }
  | { k: 'start' } | { k: 'roll' } | { k: 'move'; token: number };

export interface IceServer { urls: string | string[]; username?: string; credential?: string }

export type ClientMsg =
  | { t: 'join'; avatar: AvatarConfig }
  | { t: 'avatar'; avatar: AvatarConfig }
  | { t: 'state'; state: PlayerState }
  | { t: 'signal'; to: string; data: unknown }
  | { t: 'game'; a: GameAction };

/** Snapshot row: [id, x, z, ry, vehicle, speed] */
export type SnapRow = [string, number, number, number, VehicleKind, number];
export type ServerMsg =
  | { t: 'welcome'; id: string; players: PlayerInfo[]; ice: IceServer[]; games: GameView[] }
  | { t: 'joined'; player: PlayerInfo }
  | { t: 'left'; id: string }
  | { t: 'snap'; p: SnapRow[] }
  | { t: 'avatar'; id: string; avatar: AvatarConfig }
  | { t: 'signal'; from: string; data: unknown }
  | { t: 'games'; list: GameView[] }
  | { t: 'game'; game: GameView }
  | { t: 'gone'; id: string }
  | { t: 'error'; msg: string };

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export function sanitizeState(s: unknown): PlayerState | null {
  if (!s || typeof s !== 'object') return null;
  const o = s as Record<string, unknown>;
  if (!num(o.x) || !num(o.z) || !num(o.ry) || !isVehicle(o.v)) return null;
  const lim = CITY.half;
  return { x: clamp(o.x, -lim, lim), z: clamp(o.z, -lim, lim), ry: clamp(o.ry, -7, 7), v: o.v, s: num(o.s) ? clamp(o.s, 0, 40) : 0 };
}

function sanitizeAction(a: unknown): GameAction | null {
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  switch (o.k) {
    case 'create': return o.kind === 'tag' || o.kind === 'ludo' ? { k: 'create', kind: o.kind } : null;
    case 'join': return typeof o.id === 'string' && o.id.length <= 64 ? { k: 'join', id: o.id } : null;
    case 'leave': case 'start': case 'roll': return { k: o.k };
    case 'move': return Number.isInteger(o.token) && (o.token as number) >= 0 && (o.token as number) <= 3 ? { k: 'move', token: o.token as number } : null;
    default: return null;
  }
}

/** Parse and validate an untrusted client message. Returns null if invalid. */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (typeof raw !== 'string' || raw.length > 8192) return null;
  let m: Record<string, unknown>;
  try { m = JSON.parse(raw); } catch { return null; }
  if (!m || typeof m !== 'object') return null;
  switch (m.t) {
    case 'join': case 'avatar': return { t: m.t, avatar: sanitizeAvatar(m.avatar) };
    case 'state': { const s = sanitizeState(m.state); return s ? { t: 'state', state: s } : null; }
    case 'signal':
      if (typeof m.to === 'string' && m.to.length <= 64 && m.data !== undefined && JSON.stringify(m.data).length <= 6000) return { t: 'signal', to: m.to, data: m.data };
      return null;
    case 'game': { const a = sanitizeAction(m.a); return a ? { t: 'game', a } : null; }
    default: return null;
  }
}
