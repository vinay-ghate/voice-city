import { describe, it, expect } from 'vitest';
import { parseClientMsg, newLudo, rollDice, applyMove, legalMoves, removeLudoPlayer, TagGame, LUDO_HOME } from '../src/index';

describe('protocol', () => {
  it('rejects garbage', () => {
    for (const r of ['', 'nope', '{}', '{"t":"x"}', '{"t":"state","state":{"x":"a"}}', 'x'.repeat(9000)]) expect(parseClientMsg(r)).toBeNull();
  });
  it('clamps state values', () => {
    const m = parseClientMsg(JSON.stringify({ t: 'state', state: { x: 9999, z: -9999, ry: 1, v: 'car', s: 999 } }));
    expect(m).toMatchObject({ t: 'state', state: { x: 100, z: -100, s: 40 } });
  });
  it('rejects unknown vehicles', () => expect(parseClientMsg(JSON.stringify({ t: 'state', state: { x: 0, z: 0, ry: 0, v: 'rocket' } }))).toBeNull());
  it('sanitizes join avatars', () => {
    const m = parseClientMsg(JSON.stringify({ t: 'join', avatar: { name: 'A', age: 'old' } }));
    expect(m && m.t === 'join' && m.avatar.name).toBe('A');
  });
  it('validates game actions', () => {
    expect(parseClientMsg('{"t":"game","a":{"k":"create","kind":"ludo"}}')).toMatchObject({ a: { k: 'create' } });
    expect(parseClientMsg('{"t":"game","a":{"k":"create","kind":"chess"}}')).toBeNull();
    expect(parseClientMsg('{"t":"game","a":{"k":"move","token":9}}')).toBeNull();
  });
});

describe('ludo', () => {
  const g = () => newLudo(['a', 'b']);
  it('needs 2-4 players', () => { expect(() => newLudo(['a'])).toThrow(); expect(() => newLudo(['a', 'b', 'c', 'd', 'e'])).toThrow(); });
  it('passes the turn when no move is possible', () => {
    const s = rollDice(g(), 3);
    expect(s.turn).toBe(1);
    expect(s.roll).toBeNull();
  });
  it('a six lets a token leave the yard and grants another roll', () => {
    let s = rollDice(g(), 6);
    expect(legalMoves(s)).toEqual([0, 1, 2, 3]);
    s = applyMove(s, 0);
    expect(s.tokens[0][0]).toBe(0);
    expect(s.turn).toBe(0);
    expect(s.roll).toBeNull();
  });
  it('moves forward and passes the turn on non-six', () => {
    let s = applyMove(rollDice(g(), 6), 0);
    s = applyMove(rollDice(s, 4), 0);
    expect(s.tokens[0][0]).toBe(4);
    expect(s.turn).toBe(1);
  });
  it('captures an opponent on a normal square', () => {
    const s = g();
    s.tokens[0][0] = 12;           // color 0: square 12, a roll of 2 lands on square 14
    s.tokens[1][0] = 14 + 52 - 26; // color 2 starts at 26, so progress 40 is square 14
    const r = applyMove(rollDice(s, 2), 0);
    expect(r.tokens[0][0]).toBe(14);
    expect(r.tokens[1][0]).toBe(-1);
    expect(r.turn).toBe(0); // capture grants another turn
  });
  it('does not capture on safe squares', () => {
    const s = g();
    s.tokens[0][0] = 7;               // moves to square 8, a star square
    s.tokens[1][0] = 8 + 52 - 26;     // opponent on square 8
    const r = applyMove(rollDice(s, 1), 0);
    expect(r.tokens[1][0]).toBe(8 + 52 - 26);
  });
  it('requires an exact roll to finish and declares a winner', () => {
    const s = g();
    s.tokens[0] = [LUDO_HOME, LUDO_HOME, LUDO_HOME, 53];
    expect(legalMoves(s, 4)).toEqual([]);
    expect(legalMoves(s, 3)).toEqual([3]);
    const r = applyMove(rollDice(s, 3), 3);
    expect(r.winner).toBe(0);
    expect(() => rollDice(r, 2)).toThrow();
  });
  it('three sixes forfeit the turn', () => {
    let s = g();
    s = applyMove(rollDice(s, 6), 0);
    s = applyMove(rollDice(s, 6), 1);
    s = rollDice(s, 6);
    expect(s.turn).toBe(1);
  });
  it('rejects illegal moves and bad dice', () => {
    expect(() => applyMove(g(), 0)).toThrow();
    expect(() => rollDice(g(), 7)).toThrow();
    expect(() => applyMove(rollDice(g(), 3), 0)).toThrow();
  });
  it('removing a player ends the game when one is left', () => {
    expect(removeLudoPlayer(g(), 'a')).toBeNull();
    const s3 = removeLudoPlayer(newLudo(['a', 'b', 'c']), 'b')!;
    expect(s3.players).toEqual(['a', 'c']);
  });
});

describe('tag', () => {
  const pos = (m: Record<string, { x: number; z: number }>) => (id: string) => m[id];
  it('transfers it on contact and gives a cooldown', () => {
    const t = new TagGame(['a', 'b'], 60, () => 0); // a is it
    const p = { a: { x: 0, z: 0 }, b: { x: 1, z: 0 } };
    t.tick(0.1, pos(p));
    expect(t.it).toBe('b');
    t.tick(0.1, pos(p));
    expect(t.it).toBe('b'); // cooldown stops tag-back
  });
  it('scores time spent not it and ends with a winner', () => {
    const t = new TagGame(['a', 'b'], 1, () => 0);
    const p = { a: { x: 0, z: 0 }, b: { x: 50, z: 0 } };
    for (let i = 0; i < 12; i++) t.tick(0.1, pos(p));
    const v = t.view();
    expect(v.ended).toBe(true);
    expect(v.winner).toBe('b');
    expect(v.scores.a).toBe(0);
  });
  it('ends when too few players remain and reassigns it', () => {
    const t = new TagGame(['a', 'b', 'c'], 60, () => 0);
    t.remove('a', () => 0);
    expect(t.it).toBe('b');
    t.remove('b');
    expect(t.ended).toBe(true);
  });
});

