import { AvatarConfig, sanitizeAvatar } from './avatar';
import { VehicleKind, isVehicle } from './vehicles';
import { CITY } from './world';
import type { LudoState } from './ludo';
import type { TagView } from './tag';
import type { GridState, SnakesState, RaceView } from './boardgames';
import { WeaponKind, isWeapon } from './combat';
import { RoomChoice, RoomInfo, sanitizeRoomChoice } from './rooms';

export interface PlayerState { x: number; z: number; ry: number; v: VehicleKind; s: number }
/** Combat status of a player. Kills and deaths last for the current visit only. */
export interface CombatInfo { hp: number; kills: number; deaths: number; streak: number; w: WeaponKind; alive: boolean }
/** bot: a practice-mode bot run by the server (no voice) */
export interface PlayerInfo { id: string; avatar: AvatarConfig; state: PlayerState; c: CombatInfo; bot?: boolean }
export type GameKind = 'tag' | 'ludo' | 'tictactoe' | 'connect4' | 'snakes' | 'race';
export const GAME_KINDS: GameKind[] = ['tag', 'ludo', 'tictactoe', 'connect4', 'snakes', 'race'];
export const GAME_MAX: Record<GameKind, number> = { tag: 8, ludo: 4, tictactoe: 2, connect4: 2, snakes: 4, race: 8 };
export const GAME_MIN: Record<GameKind, number> = { tag: 2, ludo: 2, tictactoe: 2, connect4: 2, snakes: 2, race: 2 };

export interface GameView {
  id: string; kind: GameKind; status: 'lobby' | 'playing' | 'ended'; host: string;
  players: { id: string; name: string }[]; max: number; tag?: TagView; ludo?: LudoState; grid?: GridState; snakes?: SnakesState; race?: RaceView;
}
export type GameAction =
  | { k: 'create'; kind: GameKind } | { k: 'join'; id: string } | { k: 'leave' }
  | { k: 'start' } | { k: 'roll' } | { k: 'move'; token: number } | { k: 'play'; n: number };

export interface ChatMsg { id: number; from: string; name: string; text: string; ts: number }
export const CHAT_MAX = 200;
export const CHAT_HISTORY = 50;

/** Clean a chat line: no control characters, collapsed whitespace, limited length. Returns null if nothing is left. */
export function sanitizeChat(text: unknown): string | null {
  if (typeof text !== 'string') return null;
  const t = text.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, CHAT_MAX);
  return t ? t : null;
}

export interface IceServer { urls: string | string[]; username?: string; credential?: string }

export type ClientMsg =
  /** room is optional: without it you join the public city */
  | { t: 'join'; avatar: AvatarConfig; room?: RoomChoice }
  | { t: 'avatar'; avatar: AvatarConfig }
  | { t: 'state'; state: PlayerState }
  | { t: 'signal'; to: string; data: unknown }
  | { t: 'game'; a: GameAction }
  | { t: 'chat'; text: string }
  | { t: 'horn' }
  | { t: 'weapon'; w: WeaponKind }
  | { t: 'shoot'; yaw: number };

/** Snapshot row: [id, x, z, ry, vehicle, speed] */
export type SnapRow = [string, number, number, number, VehicleKind, number];
export type ServerMsg =
  | { t: 'welcome'; id: string; room: RoomInfo; players: PlayerInfo[]; ice: IceServer[]; games: GameView[]; chat: ChatMsg[] }
  | { t: 'chat'; msg: ChatMsg }
  | { t: 'horn'; id: string; v: VehicleKind }
  | { t: 'weapon'; id: string; w: WeaponKind }
  /** a shot: from (x, z) toward yaw, tracer length d, and who it hit (if anyone) */
  | { t: 'shot'; id: string; w: WeaponKind; x: number; z: number; yaw: number; d: number; hit: string | null }
  /** health changed; by/dmg are set when it was damage */
  | { t: 'hp'; id: string; hp: number; by?: string; dmg?: number }
  | { t: 'kill'; killer: string; victim: string; w: WeaponKind; streak: number }
  | { t: 'respawn'; id: string; x: number; z: number }
  | { t: 'joined'; player: PlayerInfo }
  | { t: 'left'; id: string }
  | { t: 'snap'; p: SnapRow[] }
  | { t: 'avatar'; id: string; avatar: AvatarConfig }
  | { t: 'signal'; from: string; data: unknown }
  | { t: 'games'; list: GameView[] }
  | { t: 'game'; game: GameView }
  | { t: 'gone'; id: string }
  /** practice mode: current level (1-10), bots out at once, your knock-outs, knock-outs needed for the next level (0 at the top) */
  | { t: 'practice'; level: number; bots: number; kills: number; next: number }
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
    case 'create': return typeof o.kind === 'string' && (GAME_KINDS as string[]).includes(o.kind) ? { k: 'create', kind: o.kind as GameKind } : null;
    case 'play': return Number.isInteger(o.n) && (o.n as number) >= 0 && (o.n as number) <= 63 ? { k: 'play', n: o.n as number } : null;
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
    case 'join': {
      const room = m.room === undefined ? undefined : sanitizeRoomChoice(m.room);
      if (room === null) return null;
      return room ? { t: 'join', avatar: sanitizeAvatar(m.avatar), room } : { t: 'join', avatar: sanitizeAvatar(m.avatar) };
    }
    case 'avatar': return { t: 'avatar', avatar: sanitizeAvatar(m.avatar) };
    case 'state': { const s = sanitizeState(m.state); return s ? { t: 'state', state: s } : null; }
    case 'signal':
      if (typeof m.to === 'string' && m.to.length <= 64 && m.data !== undefined && JSON.stringify(m.data).length <= 6000) return { t: 'signal', to: m.to, data: m.data };
      return null;
    case 'game': { const a = sanitizeAction(m.a); return a ? { t: 'game', a } : null; }
    case 'horn': return { t: 'horn' };
    case 'weapon': return isWeapon(m.w) ? { t: 'weapon', w: m.w } : null;
    case 'shoot': return num(m.yaw) && Math.abs(m.yaw) < 100 ? { t: 'shoot', yaw: m.yaw } : null;
    case 'chat': { const text = sanitizeChat(m.text); return text ? { t: 'chat', text } : null; }
    default: return null;
  }
}




