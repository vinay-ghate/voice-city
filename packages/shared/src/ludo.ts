export const LUDO_TRACK = 52;
export const LUDO_START = [0, 13, 26, 39];
const SAFE = new Set<number>([...LUDO_START, ...LUDO_START.map((s) => (s + 8) % LUDO_TRACK)]);
export const LUDO_HOME = 56; // progress value of a finished token; -1 = in yard, 0..50 track, 51..55 home column

export interface LudoState {
  players: string[];        // player id per seat
  colors: number[];         // board color index (0..3) per seat
  tokens: number[][];       // tokens[seat][i] = progress
  turn: number;             // seat whose turn it is
  roll: number | null;      // rolled value waiting for a move
  sixes: number;            // consecutive sixes this turn
  winner: number | null;    // winning seat
  log: string;
}

export function newLudo(players: string[]): LudoState {
  const n = players.length;
  if (n < 2 || n > 4) throw new Error('Ludo needs 2 to 4 players');
  const colors = n === 2 ? [0, 2] : [0, 1, 2, 3].slice(0, n);
  return { players: [...players], colors, tokens: players.map(() => [-1, -1, -1, -1]), turn: 0, roll: null, sixes: 0, winner: null, log: 'Game started' };
}

export function trackSquare(color: number, progress: number): number | null {
  return progress >= 0 && progress <= 50 ? (LUDO_START[color] + progress) % LUDO_TRACK : null;
}

export function legalMoves(s: LudoState, roll: number = s.roll ?? 0): number[] {
  if (s.winner !== null || !roll) return [];
  const out: number[] = [];
  s.tokens[s.turn].forEach((p, i) => {
    if (p === -1 ? roll === 6 : p + roll <= LUDO_HOME) out.push(i);
  });
  return out;
}

const nextTurn = (s: LudoState) => { s.turn = (s.turn + 1) % s.players.length; s.roll = null; s.sixes = 0; };

export function rollDice(state: LudoState, value: number): LudoState {
  if (state.winner !== null || state.roll !== null) throw new Error('Cannot roll now');
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Bad dice value');
  const s = structuredClone(state);
  if (value === 6 && s.sixes === 2) { s.log = 'Three sixes, turn passes'; nextTurn(s); return s; }
  s.roll = value;
  if (value === 6) s.sixes += 1;
  if (!legalMoves(s).length) { s.log = `Rolled ${value}, no move`; nextTurn(s); }
  else s.log = `Rolled ${value}`;
  return s;
}

export function applyMove(state: LudoState, token: number): LudoState {
  if (state.roll === null || !legalMoves(state).includes(token)) throw new Error('Illegal move');
  const s = structuredClone(state);
  const roll = s.roll as number;
  const seat = s.turn;
  const from = s.tokens[seat][token];
  const to = from === -1 ? 0 : from + roll;
  s.tokens[seat][token] = to;
  let captured = false;
  const sq = trackSquare(s.colors[seat], to);
  if (sq !== null && !SAFE.has(sq)) {
    s.tokens.forEach((list, other) => {
      if (other === seat) return;
      list.forEach((p, i) => {
        if (trackSquare(s.colors[other], p) === sq) { list[i] = -1; captured = true; }
      });
    });
  }
  if (s.tokens[seat].every((p) => p === LUDO_HOME)) { s.winner = seat; s.roll = null; s.log = 'Won the game'; return s; }
  const bonus = roll === 6 || captured || to === LUDO_HOME;
  s.log = captured ? 'Captured a token' : to === LUDO_HOME ? 'Token reached home' : `Moved ${roll}`;
  if (bonus) s.roll = null; else nextTurn(s);
  return s;
}

/** Remove a player mid-game; returns the new state or null if fewer than 2 remain. */
export function removeLudoPlayer(state: LudoState, id: string): LudoState | null {
  const i = state.players.indexOf(id);
  if (i < 0) return state;
  const s = structuredClone(state);
  s.players.splice(i, 1); s.colors.splice(i, 1); s.tokens.splice(i, 1);
  if (s.players.length < 2) return null;
  if (s.turn > i) s.turn -= 1;
  else if (s.turn === i) { s.turn = s.turn % s.players.length; s.roll = null; s.sixes = 0; }
  if (s.winner !== null) s.winner = null;
  return s;
}
