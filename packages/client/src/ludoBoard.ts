import { LUDO_START } from '@vc/shared';

/** The 52 track squares as (column,row) on a 15x15 board, clockwise, starting at colour 0's start square. */
export const TRACK: [number, number][] = [
  [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [6, 5], [6, 4], [6, 3], [6, 2], [6, 1], [6, 0], [7, 0], [8, 0],
  [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [9, 6], [10, 6], [11, 6], [12, 6], [13, 6], [14, 6], [14, 7], [14, 8],
  [13, 8], [12, 8], [11, 8], [10, 8], [9, 8], [8, 9], [8, 10], [8, 11], [8, 12], [8, 13], [8, 14], [7, 14], [6, 14],
  [6, 13], [6, 12], [6, 11], [6, 10], [6, 9], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8], [0, 7], [0, 6],
];
const YARD: [number, number][] = [[1, 1], [4, 1], [1, 4], [4, 4]];

/** Rotate a square 90 degrees clockwise `n` times around the board centre. */
export function rot(p: [number, number], n: number): [number, number] {
  let [x, y] = p;
  for (let i = 0; i < ((n % 4) + 4) % 4; i++) [x, y] = [14 - y, x];
  return [x, y];
}

/** Board square of a token. progress: -1 yard, 0..50 track, 51..55 home column, 56 finished. */
export function ludoCell(color: number, progress: number, token = 0): { x: number; y: number } {
  let p: [number, number];
  if (progress < 0) p = rot(YARD[token % 4], color);
  else if (progress <= 50) p = TRACK[(LUDO_START[color] + progress) % 52];
  else if (progress <= 55) p = rot([progress - 50, 7], color);
  else p = rot([6, 7], color);
  return { x: p[0], y: p[1] };
}
