// ---------- Tic-Tac-Toe and Connect Four ----------
export type GridKind = 'tictactoe' | 'connect4';
export interface GridState {
  kind: GridKind; cols: number; rows: number; cells: number[]; players: string[];
  turn: number; winner: number | null; draw: boolean; line: number[]; log: string;
}
const GRID: Record<GridKind, { cols: number; rows: number; k: number }> = { tictactoe: { cols: 3, rows: 3, k: 3 }, connect4: { cols: 7, rows: 6, k: 4 } };

export function newGrid(kind: GridKind, players: string[]): GridState {
  if (players.length !== 2) throw new Error('Needs exactly 2 players');
  const { cols, rows } = GRID[kind];
  return { kind, cols, rows, cells: Array(cols * rows).fill(-1), players: [...players], turn: 0, winner: null, draw: false, line: [], log: 'Game started' };
}

function findLine(cells: number[], cols: number, rows: number, at: number, k: number, who: number): number[] | null {
  const x0 = at % cols, y0 = Math.floor(at / cols);
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const line = [at];
    for (const sgn of [1, -1]) {
      let x = x0 + dx * sgn, y = y0 + dy * sgn;
      while (x >= 0 && x < cols && y >= 0 && y < rows && cells[y * cols + x] === who) { line.push(y * cols + x); x += dx * sgn; y += dy * sgn; }
    }
    if (line.length >= k) return line;
  }
  return null;
}

/** Tic-Tac-Toe: index is the cell (0..8). Connect Four: index is the column (0..6); the piece drops to the lowest free row. */
export function gridMove(s: GridState, index: number): GridState {
  if (s.winner !== null || s.draw) throw new Error('Game is over');
  if (!Number.isInteger(index)) throw new Error('Bad move');
  let cell = -1;
  if (s.kind === 'tictactoe') {
    if (index < 0 || index >= s.cells.length || s.cells[index] !== -1) throw new Error('Cell taken');
    cell = index;
  } else {
    if (index < 0 || index >= s.cols) throw new Error('Bad column');
    for (let r = s.rows - 1; r >= 0; r--) if (s.cells[r * s.cols + index] === -1) { cell = r * s.cols + index; break; }
    if (cell < 0) throw new Error('Column is full');
  }
  const n = structuredClone(s);
  n.cells[cell] = s.turn;
  const line = findLine(n.cells, n.cols, n.rows, cell, GRID[s.kind].k, s.turn);
  if (line) { n.winner = s.turn; n.line = line; n.log = 'Won the game'; }
  else if (n.cells.every((c) => c !== -1)) { n.draw = true; n.log = 'Draw'; }
  else { n.turn = 1 - s.turn; n.log = 'Moved'; }
  return n;
}

// ---------- Snakes and Ladders ----------
export const LADDERS: Record<number, number> = { 1: 38, 4: 14, 9: 31, 21: 42, 28: 84, 36: 44, 51: 67, 71: 91, 80: 100 };
export const SNAKES: Record<number, number> = { 16: 6, 47: 26, 49: 11, 56: 53, 62: 19, 64: 60, 87: 24, 93: 73, 95: 75, 98: 78 };
export interface SnakesState { players: string[]; pos: number[]; turn: number; roll: number | null; winner: number | null; log: string }

export function newSnakes(players: string[]): SnakesState {
  if (players.length < 2 || players.length > 4) throw new Error('Needs 2 to 4 players');
  return { players: [...players], pos: players.map(() => 0), turn: 0, roll: null, winner: null, log: 'Game started' };
}

/** Roll applies immediately: move, then climb a ladder or slide down a snake. A 6 gives another turn. */
export function snakesRoll(state: SnakesState, value: number): SnakesState {
  if (state.winner !== null) throw new Error('Game is over');
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Bad dice value');
  const s = structuredClone(state);
  const seat = s.turn;
  s.roll = value;
  let to = s.pos[seat] + value;
  let log = `Rolled ${value}`;
  if (to > 100) { to = s.pos[seat]; log += ', needs an exact roll'; }
  else if (LADDERS[to]) { log += `, ladder ${to} to ${LADDERS[to]}`; to = LADDERS[to]; }
  else if (SNAKES[to]) { log += `, snake ${to} to ${SNAKES[to]}`; to = SNAKES[to]; }
  s.pos[seat] = to;
  s.log = log;
  if (to === 100) { s.winner = seat; s.log = 'Reached 100 and won'; return s; }
  if (value !== 6) s.turn = (seat + 1) % s.players.length;
  return s;
}

export function removeSnakesPlayer(state: SnakesState, id: string): SnakesState | null {
  const i = state.players.indexOf(id);
  if (i < 0) return state;
  const s = structuredClone(state);
  s.players.splice(i, 1); s.pos.splice(i, 1);
  if (s.players.length < 2) return null;
  if (s.turn > i) s.turn -= 1; else if (s.turn === i) s.turn %= s.players.length;
  return s;
}

// ---------- Race ----------
export const RACE_POINTS: [number, number][] = [[-20, -20], [60, -20], [60, 60], [-20, 60], [-60, 20], [-60, -60], [20, -60]];
export const RACE_RADIUS = 7;
export const RACE_SECONDS = 150;
export interface RaceView { total: number; progress: Record<string, number>; timeLeft: number; ended: boolean; winner: string | null }
type P = { x: number; z: number } | undefined;

/** Race: reach every checkpoint in order. First to finish wins; when time runs out, most checkpoints wins. */
export class RaceGame {
  progress: Record<string, number> = {};
  timeLeft: number;
  ended = false;
  winner: string | null = null;
  constructor(public ids: string[], duration = RACE_SECONDS) {
    this.timeLeft = duration;
    ids.forEach((id) => (this.progress[id] = 0));
  }
  remove(id: string): void {
    this.ids = this.ids.filter((x) => x !== id);
    delete this.progress[id];
    if (this.ids.length < 2) this.finish();
  }
  tick(dt: number, pos: (id: string) => P): void {
    if (this.ended) return;
    this.timeLeft -= dt;
    for (const id of this.ids) {
      const p = pos(id), cp = RACE_POINTS[this.progress[id]];
      if (p && cp && Math.hypot(p.x - cp[0], p.z - cp[1]) <= RACE_RADIUS) {
        this.progress[id] += 1;
        if (this.progress[id] >= RACE_POINTS.length) { this.winner = id; this.finish(); return; }
      }
    }
    if (this.timeLeft <= 0) this.finish();
  }
  private finish(): void {
    this.ended = true; this.timeLeft = Math.max(0, this.timeLeft);
    if (!this.winner) { let best = -1, tie = false; for (const id of this.ids) { const v = this.progress[id]; if (v > best) { best = v; this.winner = id; tie = false; } else if (v === best) tie = true; } if (tie || best <= 0) this.winner = null; }
  }
  view(): RaceView {
    return { total: RACE_POINTS.length, progress: { ...this.progress }, timeLeft: Math.round(this.timeLeft * 10) / 10, ended: this.ended, winner: this.winner };
  }
}
