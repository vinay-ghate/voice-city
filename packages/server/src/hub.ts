import { CHAT_HISTORY, ChatMsg, IceServer, PlayerInfo, uniqueName, PlayerState, ServerMsg, SnapRow, parseClientMsg, randomSpawn, GameView } from '@vc/shared';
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
}
export interface HubOptions { ice?: IceServer[]; rng?: () => number; now?: () => number; idGen?: () => string; dice?: () => number }

const CHAT_GAP_MS = 600;
const HORN_GAP_MS = 400;
const RATE = 60;   // messages per second
const BURST = 120;

export class Hub {
  readonly conns = new Map<string, Conn>();
  readonly games: GameManager;
  private ice: IceServer[];
  private rng: () => number;
  private now: () => number;
  private idGen: () => string;
  private keyAcc = 0;
  private chat: ChatMsg[] = [];
  private chatSeq = 0;
  private seq = 0;

  constructor(o: HubOptions = {}) {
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
    const c: Conn = { id: this.idGen(), send, dirty: false, tokens: BURST, lastRefill: this.now(), lastChat: -1e9, lastHorn: -1e9 };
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
      c.player = { id: c.id, avatar: { ...m.avatar, name: uniqueName(m.avatar.name, taken) }, state };
      c.send({ t: 'welcome', id: c.id, players: [...this.conns.values()].filter((x) => x.player).map((x) => x.player!), ice: this.ice, games: this.games.list(), chat: this.chat });
      this.broadcast({ t: 'joined', player: c.player }, c.id);
      return;
    }
    if (!c.player) return;
    switch (m.t) {
      case 'state': c.player.state = m.state; c.dirty = true; break;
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
    }
  }

  disconnect(c: Conn): void {
    if (!this.conns.delete(c.id)) return;
    if (c.player) { this.games.drop(c.id); this.broadcast({ t: 'left', id: c.id }); }
  }

  /** Called ~15 times per second: send changed players, and a full keyframe every 2 seconds. */
  tick(dt: number): void {
    this.games.tick(dt);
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




