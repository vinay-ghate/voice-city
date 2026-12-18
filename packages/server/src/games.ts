import {
  GAME_MAX, GAME_MIN, GameAction, GameKind, GameView, GridState, LudoState, RaceGame, SnakesState, TagGame,
  applyMove, gridMove, newGrid, newLudo, newSnakes, removeLudoPlayer, removeSnakesPlayer, rollDice, snakesRoll,
} from '@vc/shared';

export interface Member { id: string; name: string }
interface Game {
  id: string; kind: GameKind; host: string; members: Member[]; status: 'lobby' | 'playing' | 'ended';
  tag?: TagGame; ludo?: LudoState; grid?: GridState; snakes?: SnakesState; race?: RaceGame;
}
export interface GameHooks {
  /** Send an updated game to its members. */
  toMembers(ids: string[], game: GameView): void;
  /** The list of games changed; tell everyone. */
  listChanged(list: GameView[]): void;
  position(id: string): { x: number; z: number } | undefined;
  error(id: string, msg: string): void;
}

export class GameManager {
  private games = new Map<string, Game>();
  private seq = 0;
  private tagAcc = 0;
  constructor(private hooks: GameHooks, private rng: () => number = Math.random, private dice: () => number = () => 1 + Math.floor(rng() * 6)) {}

  private view(g: Game): GameView {
    const v: GameView = { id: g.id, kind: g.kind, status: g.status, host: g.host, players: g.members.map((m) => ({ ...m })), max: GAME_MAX[g.kind] };
    if (g.tag) v.tag = g.tag.view();
    if (g.ludo) v.ludo = g.ludo;
    if (g.grid) v.grid = g.grid;
    if (g.snakes) v.snakes = g.snakes;
    if (g.race) v.race = g.race.view();
    return v;
  }
  list(): GameView[] { return [...this.games.values()].map((g) => this.view(g)); }
  private gameOf(id: string): Game | undefined { for (const g of this.games.values()) if (g.members.some((m) => m.id === id)) return g; return undefined; }
  private push(g: Game) { this.hooks.toMembers(g.members.map((m) => m.id), this.view(g)); }
  private changed() { this.hooks.listChanged(this.list()); }

  handle(id: string, name: string, a: GameAction): void {
    const mine = this.gameOf(id);
    switch (a.k) {
      case 'create': {
        if (mine) return this.hooks.error(id, 'Leave your current game first');
        const g: Game = { id: `g${++this.seq}`, kind: a.kind, host: id, members: [{ id, name }], status: 'lobby' };
        this.games.set(g.id, g); this.changed(); return;
      }
      case 'join': {
        const g = this.games.get(a.id);
        if (mine) return this.hooks.error(id, 'Leave your current game first');
        if (!g || g.status !== 'lobby') return this.hooks.error(id, 'Game is not open');
        if (g.members.length >= GAME_MAX[g.kind]) return this.hooks.error(id, 'Game is full');
        g.members.push({ id, name }); this.changed(); return;
      }
      case 'leave': if (mine) this.leave(mine, id); return;
      case 'start': {
        if (!mine || mine.host !== id || mine.status !== 'lobby') return;
        if (mine.members.length < GAME_MIN[mine.kind]) return this.hooks.error(id, `Needs at least ${GAME_MIN[mine.kind]} players`);
        const ids = mine.members.map((m) => m.id);
        mine.status = 'playing';
        switch (mine.kind) {
          case 'tag': mine.tag = new TagGame(ids, 60, this.rng); break;
          case 'ludo': mine.ludo = newLudo(ids); break;
          case 'tictactoe': case 'connect4': mine.grid = newGrid(mine.kind, ids.slice(0, 2)); break;
          case 'snakes': mine.snakes = newSnakes(ids); break;
          case 'race': mine.race = new RaceGame(ids); break;
        }
        this.changed(); return;
      }
      case 'roll': {
        const g = mine; if (!g || g.status !== 'playing') return;
        if (g.ludo) {
          if (g.ludo.players[g.ludo.turn] !== id || g.ludo.roll !== null) return;
          g.ludo = rollDice(g.ludo, this.dice()); this.afterLudo(g);
        } else if (g.snakes) {
          if (g.snakes.players[g.snakes.turn] !== id) return;
          g.snakes = snakesRoll(g.snakes, this.dice());
          if (g.snakes.winner !== null) { g.status = 'ended'; this.changed(); }
          this.push(g);
        }
        return;
      }
      case 'move': {
        const g = mine; if (!g?.ludo || g.status !== 'playing') return;
        if (g.ludo.players[g.ludo.turn] !== id) return;
        try { g.ludo = applyMove(g.ludo, a.token); } catch { return this.hooks.error(id, 'Illegal move'); }
        this.afterLudo(g); return;
      }
      case 'play': {
        const g = mine; if (!g?.grid || g.status !== 'playing') return;
        if (g.grid.players[g.grid.turn] !== id) return;
        try { g.grid = gridMove(g.grid, a.n); } catch (e) { return this.hooks.error(id, e instanceof Error ? e.message : 'Illegal move'); }
        if (g.grid.winner !== null || g.grid.draw) { g.status = 'ended'; this.changed(); }
        this.push(g); return;
      }
    }
  }

  private afterLudo(g: Game) {
    if (g.ludo && g.ludo.winner !== null) { g.status = 'ended'; this.changed(); }
    this.push(g);
  }

  leave(g: Game, id: string): void {
    g.members = g.members.filter((m) => m.id !== id);
    if (g.status === 'playing') {
      if (g.tag) { g.tag.remove(id, this.rng); if (g.tag.ended) g.status = 'ended'; }
      if (g.race) { g.race.remove(id); if (g.race.ended) g.status = 'ended'; }
      if (g.ludo) { const n = removeLudoPlayer(g.ludo, id); if (n) g.ludo = n; else { g.ludo = undefined; g.status = 'ended'; } }
      if (g.snakes) { const n = removeSnakesPlayer(g.snakes, id); if (n) g.snakes = n; else { g.snakes = undefined; g.status = 'ended'; } }
      if (g.grid) {
        const seat = g.grid.players.indexOf(id);
        if (seat >= 0 && g.grid.winner === null && !g.grid.draw) { g.grid = { ...g.grid, winner: 1 - seat, log: 'Opponent left' }; g.status = 'ended'; }
      }
    }
    if (!g.members.length) this.games.delete(g.id);
    else if (g.host === id) g.host = g.members[0].id;
    this.changed();
    if (this.games.has(g.id)) this.push(g);
  }

  /** Called when a player disconnects. */
  drop(id: string): void { const g = this.gameOf(id); if (g) this.leave(g, id); }

  tick(dt: number): void {
    let any = false;
    for (const g of this.games.values()) {
      if (g.status !== 'playing') continue;
      const live = g.tag ?? g.race;
      if (!live) continue;
      live.tick(dt, this.hooks.position);
      any = true;
      if (live.ended) { g.status = 'ended'; this.changed(); this.push(g); }
    }
    this.tagAcc += dt;
    if (any && this.tagAcc >= 0.5) {
      this.tagAcc = 0;
      for (const g of this.games.values()) if (g.status === 'playing' && (g.tag || g.race)) this.push(g);
    }
  }
}
