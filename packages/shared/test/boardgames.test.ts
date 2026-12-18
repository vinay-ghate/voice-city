import { describe, it, expect } from 'vitest';
import { newGrid, gridMove, newSnakes, snakesRoll, removeSnakesPlayer, RaceGame, RACE_POINTS, SNAKES, LADDERS } from '../src/index';

describe('tic-tac-toe', () => {
  const play = (moves: number[]) => moves.reduce((s, m) => gridMove(s, m), newGrid('tictactoe', ['a', 'b']));
  it('detects a row win and stops the game', () => {
    const s = play([0, 3, 1, 4, 2]);
    expect(s.winner).toBe(0); expect(s.line.sort()).toEqual([0, 1, 2]);
    expect(() => gridMove(s, 8)).toThrow();
  });
  it('detects diagonals and draws', () => {
    expect(play([0, 1, 4, 2, 8]).winner).toBe(0);
    const d = play([0, 1, 2, 4, 3, 5, 7, 6, 8]);   // classic draw
    expect(d.draw).toBe(true); expect(d.winner).toBeNull();
  });
  it('rejects taken cells and alternates turns', () => {
    const s = gridMove(newGrid('tictactoe', ['a', 'b']), 4);
    expect(s.turn).toBe(1);
    expect(() => gridMove(s, 4)).toThrow();
    expect(() => gridMove(s, 9)).toThrow();
  });
  it('needs exactly two players', () => expect(() => newGrid('tictactoe', ['a'])).toThrow());
});

describe('connect four', () => {
  const play = (cols: number[]) => cols.reduce((s, c) => gridMove(s, c), newGrid('connect4', ['a', 'b']));
  it('pieces fall to the lowest free row', () => {
    const s = play([3, 3]);
    expect(s.cells[5 * 7 + 3]).toBe(0); expect(s.cells[4 * 7 + 3]).toBe(1);
  });
  it('wins horizontally, vertically and diagonally', () => {
    expect(play([0, 0, 1, 1, 2, 2, 3]).winner).toBe(0);
    expect(play([0, 1, 0, 1, 0, 1, 0]).winner).toBe(0);
    expect(play([0, 1, 1, 2, 3, 2, 2, 3, 3, 6, 3]).winner).toBe(0);
  });
  it('rejects full columns and bad columns', () => {
    const full = play([0, 0, 0, 0, 0, 0]);
    expect(() => gridMove(full, 0)).toThrow();
    expect(() => gridMove(full, 7)).toThrow();
  });
});

describe('snakes and ladders', () => {
  const fresh = () => newSnakes(['a', 'b']);
  it('moves, and the turn passes unless a six is rolled', () => {
    let s = snakesRoll(fresh(), 3);
    expect(s.pos[0]).toBe(3); expect(s.turn).toBe(1);
    s = snakesRoll(fresh(), 6);
    expect(s.pos[0]).toBe(6); expect(s.turn).toBe(0);
  });
  it('climbs ladders and slides down snakes', () => {
    const s = fresh(); s.pos[0] = 0;
    expect(snakesRoll({ ...s, pos: [3, 0] }, 1).pos[0]).toBe(LADDERS[4]);
    expect(snakesRoll({ ...s, pos: [15, 0] }, 1).pos[0]).toBe(SNAKES[16]);
  });
  it('needs an exact roll to reach 100 and then wins', () => {
    const s = { ...fresh(), pos: [98, 0] };
    expect(snakesRoll(s, 5).pos[0]).toBe(98);
    const w = snakesRoll(s, 2);
    expect(w.winner).toBe(0);
    expect(() => snakesRoll(w, 1)).toThrow();
  });
  it('ends when too few players remain', () => {
    expect(removeSnakesPlayer(fresh(), 'a')).toBeNull();
    expect(removeSnakesPlayer(newSnakes(['a', 'b', 'c']), 'b')!.players).toEqual(['a', 'c']);
  });
  it('board data has no snake or ladder starting on another jump or on 100', () => {
    for (const from of [...Object.keys(LADDERS), ...Object.keys(SNAKES)].map(Number)) expect(from).toBeLessThan(100);
    for (const to of [...Object.values(LADDERS), ...Object.values(SNAKES)]) expect(LADDERS[to] ?? SNAKES[to]).toBeUndefined();
  });
});

describe('race', () => {
  const at = (m: Record<string, [number, number]>) => (id: string) => (m[id] ? { x: m[id][0], z: m[id][1] } : undefined);
  it('counts checkpoints in order only', () => {
    const r = new RaceGame(['a', 'b']);
    r.tick(0.1, at({ a: RACE_POINTS[1], b: RACE_POINTS[0] }));
    expect(r.progress).toEqual({ a: 0, b: 1 });   // a is at point 1 but has not reached point 0
  });
  it('first to finish wins', () => {
    const r = new RaceGame(['a', 'b']);
    for (const p of RACE_POINTS) r.tick(0.1, at({ a: p, b: [90, 90] }));
    expect(r.ended).toBe(true); expect(r.winner).toBe('a');
  });
  it('on timeout the most checkpoints wins, a tie has no winner', () => {
    const r = new RaceGame(['a', 'b'], 1);
    r.tick(0.5, at({ a: RACE_POINTS[0], b: [90, 90] })); r.tick(0.6, at({}));
    expect(r.ended).toBe(true); expect(r.winner).toBe('a');
    const t = new RaceGame(['a', 'b'], 1); t.tick(2, at({}));
    expect(t.winner).toBeNull();
  });
  it('ends when one player is left', () => { const r = new RaceGame(['a', 'b']); r.remove('a'); expect(r.ended).toBe(true); });
});
