import {
  CHAT_HISTORY, ChatMsg, IceServer, MAX_HP, PlayerInfo, PlayerState, RESPAWN_MS, SPAWN_PROTECT_MS, ServerMsg, SnapRow, Target, WEAPONS,
  GameView, RoomInfo, inSafeZone, parseClientMsg, randomSpawn, regen, resolveShot, uniqueName,
} from '@vc/shared';
import { GameManager } from './games';

export interface Conn {
  id: string;
  send: (msg: ServerMsg) => void;
  player?: PlayerInfo;
  dirty: boolean;
  tokens: number;
  lastRefill: number;
  lastChat: number;
  lastHorn: number;
  // combat (server only)
  lastShot: number;
  lastHit: number;
  respawnAt: number;
  protectUntil: number;
  hpSent: number;
}
export interface HubOptions { room?: RoomInfo; ice?: IceServer[]; rng?: () => number; now?: () => number; idGen?: () => string; dice?: () => number }

const CHAT_GAP_MS = 600;
const HORN_GAP_MS = 400;
const RATE = 60;   // messages per second
const BURST = 120;

export class Hub {
  readonly conns = new Map<string, Conn>();
  readonly games: GameManager;
  readonly room: RoomInfo;
  private ice: IceServer[];
  private rng: () => number;
  private now: () => number;
  private idGen: () => string;
  private keyAcc = 0;
  private chat: ChatMsg[] = [];
  private chatSeq = 0;
  private seq = 0;

  constructor(o: HubOptions = {}) {
    this.room = o.room ?? { kind: 'public' };
    this.ice = o.ice ?? [{ urls: 'stun:stun.l.google.com:19302' }];
    this.rng = o.rng ?? Math.random;
    this.now = o.now ?? Date.now;
    this.idGen = o.idGen ?? (() => (++this.seq).toString(36) + Math.floor(Math.random() * 1e6).toString(36));
    this.games = new GameManager({
      toMembers: (ids, game) => ids.forEach((id) => this.conns.get(id)?.send({ t: 'game', game })),
      listChanged: (list: GameView[]) => this.broadcast({ t: 'games', list }),
      position: (id) => this.conns.get(id)?.player?.state,
      error: (id, msg) => this.conns.get(id)?.send({ t: 'error', msg }),
    }, this.rng, o.dice);
  }

  get playerCount(): number { return [...this.conns.values()].filter((c) => c.player).length; }

  connect(send: (msg: ServerMsg) => void): Conn {
    const c: Conn = {
      id: this.idGen(), send, dirty: false, tokens: BURST, lastRefill: this.now(), lastChat: -1e9, lastHorn: -1e9,
      lastShot: -1e9, lastHit: -1e9, respawnAt: 0, protectUntil: 0, hpSent: MAX_HP,
    };
    this.conns.set(c.id, c);
    return c;
  }

  private broadcast(msg: ServerMsg, except?: string) {
    for (const c of this.conns.values()) if (c.player && c.id !== except) c.send(msg);
  }

  private allow(c: Conn): boolean {
    const t = this.now();
    c.tokens = Math.min(BURST, c.tokens + ((t - c.lastRefill) / 1000) * RATE);
    c.lastRefill = t;
    if (c.tokens < 1) return false;
    c.tokens -= 1;
    return true;
  }

  handle(c: Conn, raw: string): void {
    if (!this.allow(c)) return;
    const m = parseClientMsg(raw);
    if (!m) return;
    if (m.t === 'join') {
      if (c.player) return;
      const sp = randomSpawn(this.rng);
      const state: PlayerState = { x: sp.x, z: sp.z, ry: 0, v: 'walk', s: 0 };
      // two people never share a name: the later one gets a number (Calm Fox, Calm Fox 2)
      const taken = [...this.conns.values()].filter((x) => x.player).map((x) => x.player!.avatar.name);
      c.player = {
        id: c.id, avatar: { ...m.avatar, name: uniqueName(m.avatar.name, taken) }, state,
        c: { hp: MAX_HP, kills: 0, deaths: 0, streak: 0, w: 'fists', alive: true },
      };
      c.protectUntil = this.now() + SPAWN_PROTECT_MS;
      c.send({ t: 'welcome', id: c.id, room: this.room, players: [...this.conns.values()].filter((x) => x.player).map((x) => x.player!), ice: this.ice, games: this.games.list(), chat: this.chat });
      this.broadcast({ t: 'joined', player: c.player }, c.id);
      return;
    }
    if (!c.player) return;
    switch (m.t) {
      case 'state':
        if (!c.player.c.alive) break;            // knocked-out players stay where they fell until they respawn
        c.player.state = m.state; c.dirty = true; break;
      case 'avatar': c.player.avatar = m.avatar; this.broadcast({ t: 'avatar', id: c.id, avatar: m.avatar }); break;
      case 'signal': {
        const to = this.conns.get(m.to);
        if (to?.player && to.id !== c.id) to.send({ t: 'signal', from: c.id, data: m.data });
        break;
      }
      case 'game': this.games.handle(c.id, c.player.avatar.name, m.a); break;
      case 'horn': {
        const t = this.now();
        if (t - c.lastHorn < HORN_GAP_MS) break;
        c.lastHorn = t;
        this.broadcast({ t: 'horn', id: c.id, v: c.player.state.v });
        break;
      }
      case 'chat': {
        const t = this.now();
        if (t - c.lastChat < CHAT_GAP_MS) { c.send({ t: 'error', msg: 'Slow down a little' }); break; }
        c.lastChat = t;
        const msg: ChatMsg = { id: ++this.chatSeq, from: c.id, name: c.player.avatar.name, text: m.text, ts: Date.now() };
        this.chat.push(msg);
        if (this.chat.length > CHAT_HISTORY) this.chat.shift();
        this.broadcast({ t: 'chat', msg });
        break;
      }
      case 'weapon':
        if (c.player.c.w === m.w) break;
        c.player.c.w = m.w;
        this.broadcast({ t: 'weapon', id: c.id, w: m.w });
        break;
      case 'shoot': this.shoot(c, m.yaw); break;
    }
  }

  /** Server-authoritative shot: checks fire rate, safe zone, range, aim and walls, then applies damage. */
  private shoot(c: Conn, yaw: number) {
    const p = c.player!, now = this.now();
    if (!p.c.alive) return;
    const def = WEAPONS[p.c.w];
    if (now - c.lastShot < def.rate * 0.85) return;          // small tolerance for network jitter
    c.lastShot = now;
    if (inSafeZone(p.state.x, p.state.z)) { c.send({ t: 'error', msg: 'No fighting in the safe zone' }); return; }
    const targets: Target[] = [];
    for (const o of this.conns.values()) {
      if (o === c || !o.player || !o.player.c.alive || now < o.protectUntil) continue;
      if (inSafeZone(o.player.state.x, o.player.state.z)) continue;
      targets.push({ id: o.id, x: o.player.state.x, z: o.player.state.z });
    }
    const r = resolveShot(p.state.x, p.state.z, yaw, p.c.w, targets);
    this.broadcast({ t: 'shot', id: c.id, w: p.c.w, x: round(p.state.x), z: round(p.state.z), yaw: round(yaw), d: round(r.dist), hit: r.hit });
    if (r.hit) this.damage(this.conns.get(r.hit)!, c, r.damage);
  }

  private damage(target: Conn, attacker: Conn, dmg: number) {
    const t = target.player!, a = attacker.player!;
    t.c.hp = Math.max(0, t.c.hp - dmg);
    target.lastHit = this.now();
    target.hpSent = Math.round(t.c.hp);
    this.broadcast({ t: 'hp', id: target.id, hp: target.hpSent, by: attacker.id, dmg });
    if (t.c.hp > 0) return;
    t.c.alive = false; t.c.deaths += 1; t.c.streak = 0;
    target.respawnAt = this.now() + RESPAWN_MS;
    a.c.kills += 1; a.c.streak += 1;
    this.broadcast({ t: 'kill', killer: attacker.id, victim: target.id, w: a.c.w, streak: a.c.streak });
  }

  disconnect(c: Conn): void {
    if (!this.conns.delete(c.id)) return;
    if (c.player) { this.games.drop(c.id); this.broadcast({ t: 'left', id: c.id }); }
  }

  /** Respawns and slow health regeneration. */
  private combatTick(dt: number) {
    const now = this.now();
    for (const c of this.conns.values()) {
      const p = c.player; if (!p) continue;
      if (!p.c.alive) {
        if (now < c.respawnAt) continue;
        const sp = randomSpawn(this.rng);
        p.state = { ...p.state, x: sp.x, z: sp.z, s: 0 };
        p.c.alive = true; p.c.hp = MAX_HP; c.hpSent = MAX_HP; c.lastHit = -1e9;
        c.protectUntil = now + SPAWN_PROTECT_MS; c.dirty = true;
        this.broadcast({ t: 'respawn', id: c.id, x: round(sp.x), z: round(sp.z) });
        this.broadcast({ t: 'hp', id: c.id, hp: MAX_HP });
        continue;
      }
      const hp = regen(p.c.hp, now - c.lastHit, dt);
      if (hp === p.c.hp) continue;
      p.c.hp = hp;
      const shown = Math.round(hp);
      if (shown - c.hpSent >= 4 || (shown === MAX_HP && c.hpSent !== MAX_HP)) { c.hpSent = shown; this.broadcast({ t: 'hp', id: c.id, hp: shown }); }
    }
  }

  /** Called ~15 times per second: send changed players, and a full keyframe every 2 seconds. */
  tick(dt: number): void {
    this.games.tick(dt);
    this.combatTick(dt);
    this.keyAcc += dt;
    const key = this.keyAcc >= 2;
    if (key) this.keyAcc = 0;
    const rows: SnapRow[] = [];
    for (const c of this.conns.values()) {
      if (!c.player || !(c.dirty || key)) continue;
      const s = c.player.state;
      rows.push([c.id, round(s.x), round(s.z), round(s.ry), s.v, round(s.s)]);
      c.dirty = false;
    }
    if (rows.length) this.broadcast({ t: 'snap', p: rows });
  }
}
const round = (n: number) => Math.round(n * 100) / 100;
