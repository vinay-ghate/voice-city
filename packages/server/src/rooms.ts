import {
  MAX_PRACTICE_ROOMS, MAX_PRIVATE_ROOMS, ROOM_CODE_TRIES_PER_MIN, PRIVATE_ROOM_MAX, ROOM_EMPTY_GRACE_MS, ROOM_SWITCH_GAP_MS, RoomChoice, ServerMsg, makeRoomCode, parseClientMsg,
} from '@vc/shared';
import { Conn, Hub, HubOptions } from './hub';

interface PrivateRoom { hub: Hub; emptySince: number | null }

/** Most messages a socket may send before it joins a room. */
const PRE_JOIN_LIMIT = 30;

/**
 * Every room is its own Hub (players, chat, games, combat). The public city always exists. Private rooms are
 * made on request and removed after they have been empty for a while.
 */
export class Rooms {
  readonly publicHub: Hub;
  readonly privates = new Map<string, PrivateRoom>();
  /** practice rooms: one per player, removed as soon as the player leaves */
  readonly practices = new Set<Hub>();
  private now: () => number;
  private rng: () => number;
  private seq = 0;

  constructor(private o: Omit<HubOptions, 'room' | 'idGen' | 'practice'> & { practiceKillsPerLevel?: number } = {}) {
    this.now = o.now ?? Date.now;
    this.rng = o.rng ?? Math.random;
    this.publicHub = this.makeHub({ kind: 'public' });
  }

  private makeHub(room: HubOptions['room'], practice?: HubOptions['practice']): Hub {
    // ids are unique across rooms, so a player who switches rooms never clashes with an old id
    return new Hub({ ...this.o, room, practice, idGen: () => (++this.seq).toString(36) + Math.floor(this.rng() * 1e6).toString(36) });
  }

  get hubs(): Hub[] { return [this.publicHub, ...[...this.privates.values()].map((r) => r.hub), ...this.practices]; }
  get playerCount(): number { return this.hubs.reduce((n, h) => n + h.playerCount, 0); }

  /** Find or make the hub for a choice. `error` is set when the wish could not be met. */
  resolve(choice: RoomChoice | undefined): { hub: Hub | null; error?: string } {
    if (!choice || choice.k === 'public') return { hub: this.publicHub };
    if (choice.k === 'practice') {
      if (this.practices.size >= MAX_PRACTICE_ROOMS) return { hub: null, error: 'Practice is busy right now, try again in a minute' };
      const hub = this.makeHub({ kind: 'practice' }, { killsPerLevel: this.o.practiceKillsPerLevel });
      this.practices.add(hub);
      return { hub };
    }
    if (choice.k === 'create') {
      if (this.privates.size >= MAX_PRIVATE_ROOMS) return { hub: null, error: 'Too many rooms right now, try again later' };
      let code = makeRoomCode(this.rng);
      for (let i = 0; this.privates.has(code) && i < 50; i++) code = makeRoomCode(this.rng);
      if (this.privates.has(code)) return { hub: null, error: 'Could not make a room, try again' };
      const hub = this.makeHub({ kind: 'private', code });
      this.privates.set(code, { hub, emptySince: this.now() });
      return { hub };
    }
    const r = this.privates.get(choice.code);
    if (!r) return { hub: null, error: `No room with code ${choice.code}. Check the code, or create a new room.` };
    if (r.hub.playerCount >= PRIVATE_ROOM_MAX) return { hub: null, error: `Room ${choice.code} is full` };
    return { hub: r.hub };
  }

  /** A new socket. Routes its messages to the hub of the room it joined. */
  session(send: (m: ServerMsg) => void, closeSocket: () => void = () => {}): Session {
    return new Session(this, send, closeSocket, this.now);
  }

  tick(dt: number): void {
    const now = this.now();
    for (const h of this.hubs) h.tick(dt);
    for (const h of this.practices) if (h.playerCount === 0) this.practices.delete(h);
    for (const [code, r] of this.privates) {
      if (r.hub.playerCount > 0) { r.emptySince = null; continue; }
      r.emptySince ??= now;
      if (now - r.emptySince >= ROOM_EMPTY_GRACE_MS) this.privates.delete(code);
    }
  }
}

export class Session {
  hub: Hub | null = null;
  conn: Conn | null = null;
  private preJoin = 0;
  private lastSwitch = -1e9;
  private badCodes: number[] = [];

  constructor(private rooms: Rooms, private send: (m: ServerMsg) => void, private closeSocket: () => void, private now: () => number) {}

  handle(raw: string): void {
    // only join messages are looked at here; everything else goes straight to the room's hub
    if (typeof raw === 'string' && raw.length < 8192 && raw.includes('"join"')) {
      const m = parseClientMsg(raw);
      if (m?.t === 'join') { this.join(raw, m.room); return; }
    }
    if (!this.hub || !this.conn) { if (++this.preJoin > PRE_JOIN_LIMIT) this.closeSocket(); return; }
    this.hub.handle(this.conn, raw);
  }

  private join(raw: string, choice: RoomChoice | undefined) {
    const t = this.now();
    if (this.conn && t - this.lastSwitch < ROOM_SWITCH_GAP_MS) { this.send({ t: 'error', msg: 'Wait a moment before switching rooms' }); return; }
    if (choice?.k === 'code') {
      this.badCodes = this.badCodes.filter((x) => t - x < 60_000);
      if (this.badCodes.length >= ROOM_CODE_TRIES_PER_MIN) {   // even a right code: no guessing until it works
        this.send({ t: 'error', msg: 'Too many wrong codes. Wait a minute and try again.' });
        if (this.conn) return;
        choice = undefined;                             // still let a first join into the public city
      }
    }
    const r = this.rooms.resolve(choice);
    if (!r.hub && choice?.k === 'code' && !this.rooms.privates.has(choice.code)) this.badCodes.push(t);
    if (!r.hub) {
      this.send({ t: 'error', msg: r.error ?? 'Could not join that room' });
      if (this.conn) return;                            // already somewhere: stay there
      r.hub = this.rooms.publicHub;                     // first join (or a reconnect to a room that is gone): public city
    }
    if (this.conn && r.hub === this.hub) { this.send({ t: 'error', msg: 'You are already in this room' }); return; }
    if (this.conn) this.lastSwitch = t;                 // only real moves count, not the first join
    this.leave();
    this.hub = r.hub;
    this.conn = r.hub.connect(this.send);
    r.hub.handle(this.conn, raw);
  }

  private leave() {
    if (this.hub && this.conn) this.hub.disconnect(this.conn);
    this.hub = null; this.conn = null;
  }

  close(): void { this.leave(); }
}
