import { describe, it, expect } from 'vitest';
import { TRACK, ludoCell, rot } from '../src/ludoBoard';
import { LUDO_START } from '@vc/shared';

describe('ludo board mapping', () => {
  it('has 52 unique track squares, each touching the next', () => {
    expect(new Set(TRACK.map((p) => p.join(','))).size).toBe(52);
    for (let i = 0; i < 52; i++) {
      const a = TRACK[i], b = TRACK[(i + 1) % 52];
      expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))).toBe(1); // inner corners turn diagonally, as on a real board
    }
  });
  it('is symmetric: each colour start is the previous one rotated 90 degrees', () => {
    for (let i = 0; i < 52; i++) expect(TRACK[(i + 13) % 52]).toEqual(rot(TRACK[i], 1));
    expect(LUDO_START.map((s) => TRACK[s].join(','))).toEqual(['1,6', '8,1', '13,8', '6,13']);
  });
  it('places tokens in yards, on the track, in the home column and at the finish', () => {
    expect(ludoCell(0, -1, 0)).toEqual({ x: 1, y: 1 });
    expect(ludoCell(1, -1, 0)).toEqual({ x: 13, y: 1 });
    expect(ludoCell(0, 0)).toEqual({ x: 1, y: 6 });
    expect(ludoCell(0, 50)).toEqual({ x: 0, y: 7 });
    expect(ludoCell(0, 51)).toEqual({ x: 1, y: 7 });
    expect(ludoCell(0, 55)).toEqual({ x: 5, y: 7 });
    expect(ludoCell(0, 56)).toEqual({ x: 6, y: 7 });
    expect(ludoCell(2, 56)).toEqual({ x: 8, y: 7 });
  });
  it('a token never shares a square with a different colour home column', () => {
    const track = new Set(TRACK.map((p) => p.join(',')));
    for (let c = 0; c < 4; c++) for (let p = 51; p <= 56; p++) { const q = ludoCell(c, p); expect(track.has(`${q.x},${q.y}`)).toBe(false); }
  });
});

