import { LUDO_START, LudoState } from '@vc/shared';
import { TRACK, ludoCell } from './ludoBoard';

export const LUDO_COLORS = ['#8aa28f', '#7c93a8', '#d4bf7a', '#c79a8f'];
export const LUDO_TINTS = ['#dfe8dd', '#dce6ee', '#f3ecd0', '#efdfd9'];
export const LUDO_NAMES = ['Sage', 'Blue', 'Sand', 'Rose'];
const U = 20;
const NS = 'http://www.w3.org/2000/svg';
const SAFE_STARS = LUDO_START.map((s) => (s + 8) % 52);

function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

/** Classic cross-shaped Ludo board: coloured yards, start squares, home columns, centre triangles, safe stars. */
export function ludoSvg(st: LudoState, meSeat: number, movable: number[], onMove: (token: number) => void): SVGSVGElement {
  const svg = s('svg', { viewBox: `0 0 ${15 * U} ${15 * U}`, class: 'ludo-svg', id: 'ludo-board', role: 'img', 'aria-label': 'Ludo board' });
  s('rect', { x: 0, y: 0, width: 15 * U, height: 15 * U, rx: 10, fill: '#fbf8f1', stroke: '#e0d9c9' }, svg);

  // track squares
  TRACK.forEach(([x, y]) => s('rect', { x: x * U, y: y * U, width: U, height: U, fill: '#fff', stroke: '#d9d2c2', 'stroke-width': 1 }, svg));
  SAFE_STARS.forEach((i) => {
    const [x, y] = TRACK[i];
    const t = s('text', { x: x * U + U / 2, y: y * U + U / 2 + 5, 'text-anchor': 'middle', 'font-size': 14, fill: '#b8b09c' }, svg);
    t.textContent = '\u2605';
  });

  // one coloured quarter per colour, drawn for colour 0 then rotated
  for (let c = 0; c < 4; c++) {
    const g = s('g', { transform: `rotate(${90 * c} ${7.5 * U} ${7.5 * U})` }, svg);
    const col = LUDO_COLORS[c], tint = LUDO_TINTS[c];
    s('rect', { x: 0, y: 0, width: 6 * U, height: 6 * U, fill: col, stroke: '#fbf8f1', 'stroke-width': 1 }, g);
    s('rect', { x: U, y: U, width: 4 * U, height: 4 * U, rx: 10, fill: '#fffdf8' }, g);
    for (const [cx, cy] of [[1, 1], [4, 1], [1, 4], [4, 4]]) s('circle', { cx: (cx + 0.5) * U, cy: (cy + 0.5) * U, r: 0.62 * U, fill: tint, stroke: col, 'stroke-width': 2 }, g);
    for (let x = 1; x <= 5; x++) s('rect', { x: x * U, y: 7 * U, width: U, height: U, fill: tint, stroke: col, 'stroke-width': 1 }, g);
    s('rect', { x: 1 * U, y: 6 * U, width: U, height: U, fill: col, stroke: '#d9d2c2' }, g);
    s('polygon', { points: `${6 * U},${6 * U} ${6 * U},${9 * U} ${7.5 * U},${7.5 * U}`, fill: col, stroke: '#fbf8f1', 'stroke-width': 1 }, g);
  }

  // tokens
  const stack = new Map<string, number>();
  const order: { seat: number; i: number; p: number }[] = [];
  st.tokens.forEach((list, seat) => list.forEach((p, i) => order.push({ seat, i, p })));
  order.sort((a, b) => Number(movable.includes(a.i) && a.seat === meSeat) - Number(movable.includes(b.i) && b.seat === meSeat));
  for (const { seat, i, p } of order) {
    const color = st.colors[seat];
    const c = ludoCell(color, p, i);
    const key = `${c.x},${c.y}`;
    const k = p < 0 ? 0 : stack.get(key) ?? 0;
    stack.set(key, k + 1);
    const can = seat === meSeat && movable.includes(i);
    const off = p < 0 ? 0 : (k % 2 ? 1 : -1) * Math.min(k, 3) * 2.2;
    const cx = (c.x + 0.5) * U + off, cy = (c.y + 0.5) * U + (p < 0 ? 0 : k > 1 ? 3 : 0);
    const g = s('g', { class: `tok t${color}${can ? ' can' : ''}`, 'data-seat': seat, 'data-token': i, 'data-progress': p }, svg);
    if (can) { s('circle', { cx, cy, r: 0.62 * U, fill: 'none', stroke: '#3d4852', 'stroke-width': 2, 'stroke-dasharray': '4 3', class: 'ring' }, g); g.setAttribute('role', 'button'); g.setAttribute('tabindex', '0'); g.setAttribute('aria-label', `Move token ${i + 1}`); }
    s('circle', { cx, cy, r: 0.42 * U, fill: LUDO_COLORS[color], stroke: '#3d4852', 'stroke-width': 1.6 }, g);
    s('circle', { cx: cx - 2, cy: cy - 2.5, r: 0.14 * U, fill: 'rgba(255,255,255,0.55)' }, g);
    const t = s('text', { x: cx, y: cy + 3.5, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 700, fill: '#2f3a42' }, g);
    t.textContent = String(i + 1);
    if (can) {
      g.addEventListener('click', () => onMove(i));
      g.addEventListener('keydown', (e) => { if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') onMove(i); });
    }
  }
  return svg;
}

/** Unicode die face for 1 to 6. */
export const dieFace = (n: number | null) => (n ? String.fromCodePoint(0x267f + n) : '\u2684');
