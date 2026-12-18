import { GameView, RACE_POINTS, SNAKES, LADDERS } from '@vc/shared';
import { el } from './ui';
import type { GamesCtx } from './games';

const SEAT_COLORS = ['#8aa28f', '#7c93a8', '#d4bf7a', '#c79a8f'];
const nm = (g: GameView, id: string | null) => g.players.find((p) => p.id === id)?.name ?? 'Player';
const NS = 'http://www.w3.org/2000/svg';
function s<K extends keyof SVGElementTagNameMap>(tag: K, a: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(a)) e.setAttribute(k, String(v));
  parent?.appendChild(e); return e;
}

/** Tic-Tac-Toe and Connect Four. */
export function renderGrid(body: HTMLElement, g: GameView, ctx: GamesCtx): void {
  const st = g.grid!; const me = st.players.indexOf(ctx.selfId ?? '');
  const over = st.winner !== null || st.draw; const myTurn = !over && st.turn === me;
  body.append(el('div', { class: 'item', id: 'grid-status' }, el('span', {},
    st.winner !== null ? `Winner: ${nm(g, st.players[st.winner])}` : st.draw ? 'Draw' : myTurn ? 'Your turn' : `${nm(g, st.players[st.turn])}'s turn`,
    el('br'), el('small', {}, `You are ${me === 0 ? (st.kind === 'tictactoe' ? 'X' : 'Sage') : (st.kind === 'tictactoe' ? 'O' : 'Blue')}`))));
  const send = (n: number) => ctx.send({ k: 'play', n });
  if (st.kind === 'tictactoe') {
    const board = el('div', { class: 'ttt', id: 'grid-board' });
    st.cells.forEach((c, i) => {
      const b = el('button', { type: 'button', disabled: !myTurn || c !== -1, class: st.line.includes(i) ? 'win' : '' }, c === -1 ? '' : c === 0 ? 'X' : 'O');
      b.dataset.n = String(i); b.setAttribute('aria-label', `Cell ${i + 1}`);
      b.style.color = c === 1 ? SEAT_COLORS[1] : '#5d7a64';
      b.addEventListener('click', () => send(i)); board.append(b);
    });
    body.append(board);
  } else {
    const drops = el('div', { class: 'c4-drops' });
    for (let c = 0; c < st.cols; c++) { const b = el('button', { type: 'button', disabled: !myTurn || st.cells[c] !== -1 }, '\u25bc'); b.dataset.n = String(c); b.setAttribute('aria-label', `Drop in column ${c + 1}`); b.addEventListener('click', () => send(c)); drops.append(b); }
    const svg = s('svg', { viewBox: `0 0 ${st.cols * 40} ${st.rows * 40}`, class: 'c4-board', id: 'grid-board' });
    s('rect', { width: st.cols * 40, height: st.rows * 40, rx: 10, fill: '#cdd8de' }, svg);
    st.cells.forEach((c, i) => {
      const x = (i % st.cols) * 40 + 20, y = Math.floor(i / st.cols) * 40 + 20;
      const hot = st.line.includes(i);
      s('circle', { cx: x, cy: y, r: 15, fill: c === -1 ? '#fbf8f1' : SEAT_COLORS[c], stroke: hot ? '#3d4852' : '#b9c6cd', 'stroke-width': hot ? 3 : 1.5, 'data-cell': i }, svg);
    });
    body.append(drops, svg);
  }
}

function snakeXY(n: number): [number, number] {
  const r = Math.floor((n - 1) / 10); let c = (n - 1) % 10; if (r % 2) c = 9 - c;
  return [c * 30 + 15, (9 - r) * 30 + 15];
}

/** Snakes and Ladders. */
export function renderSnakes(body: HTMLElement, g: GameView, ctx: GamesCtx): void {
  const st = g.snakes!; const me = st.players.indexOf(ctx.selfId ?? '');
  const myTurn = st.winner === null && st.turn === me;
  const roll = el('button', { type: 'button', id: 'snakes-roll', disabled: !myTurn }, 'Roll');
  roll.addEventListener('click', () => ctx.send({ k: 'roll' }));
  body.append(el('div', { class: 'item', id: 'snakes-status' },
    el('span', {}, st.winner !== null ? `Winner: ${nm(g, st.players[st.winner])}` : myTurn ? 'Your turn' : `${nm(g, st.players[st.turn])}'s turn`, el('br'), el('small', {}, st.log)),
    el('div', { class: 'die', title: 'Last roll' }, st.roll ? String.fromCodePoint(0x267f + st.roll) : '\u2684'), roll));
  const svg = s('svg', { viewBox: '0 0 300 330', class: 'snakes-svg', id: 'snakes-board', role: 'img', 'aria-label': 'Snakes and ladders board' });
  for (let n = 1; n <= 100; n++) {
    const [cx, cy] = snakeXY(n);
    s('rect', { x: cx - 15, y: cy - 15, width: 30, height: 30, fill: (n + Math.floor((n - 1) / 10)) % 2 ? '#f3eedf' : '#e6efe3', stroke: '#e0d9c9', 'stroke-width': 0.6 }, svg);
    const t = s('text', { x: cx - 12, y: cy - 6, 'font-size': 7, fill: '#9aa3a8' }, svg); t.textContent = String(n);
  }
  for (const [from, to] of Object.entries(LADDERS)) {
    const [x1, y1] = snakeXY(+from), [x2, y2] = snakeXY(to);
    const dx = y2 - y1, dy = x1 - x2, len = Math.hypot(dx, dy) || 1, ox = (dx / len) * 3, oy = (dy / len) * 3;
    s('line', { x1: x1 - ox, y1: y1 - oy, x2: x2 - ox, y2: y2 - oy, stroke: '#a88f6a', 'stroke-width': 2 }, svg);
    s('line', { x1: x1 + ox, y1: y1 + oy, x2: x2 + ox, y2: y2 + oy, stroke: '#a88f6a', 'stroke-width': 2 }, svg);
    for (let k = 1; k < 6; k++) { const f = k / 6; s('line', { x1: x1 - ox + (x2 - x1) * f, y1: y1 - oy + (y2 - y1) * f, x2: x1 + ox + (x2 - x1) * f, y2: y1 + oy + (y2 - y1) * f, stroke: '#a88f6a', 'stroke-width': 1.5 }, svg); }
  }
  for (const [from, to] of Object.entries(SNAKES)) {
    const [x1, y1] = snakeXY(+from), [x2, y2] = snakeXY(to);
    const mx = (x1 + x2) / 2 + (y2 - y1) * 0.18, my = (y1 + y2) / 2 - (x2 - x1) * 0.18;
    s('path', { d: `M${x1},${y1} Q${mx},${my} ${x2},${y2}`, stroke: '#c79a8f', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }, svg);
    s('circle', { cx: x1, cy: y1, r: 5, fill: '#b5857a' }, svg);
  }
  st.pos.forEach((p, i) => {
    const [x, y] = p === 0 ? [14 + i * 16, 318] : snakeXY(p);
    const g2 = s('g', { class: 'pawn', 'data-seat': i, 'data-pos': p }, svg);
    s('circle', { cx: x + (p ? (i % 2 ? 5 : -5) : 0), cy: y + (p ? (i > 1 ? 5 : -3) : 0), r: 7, fill: SEAT_COLORS[i], stroke: '#3d4852', 'stroke-width': 1.5 }, g2);
  });
  body.append(svg);
  body.append(el('div', { class: 'list' }, ...st.players.map((id, i) => el('div', { class: 'item' }, el('span', {}, `${i === st.turn && st.winner === null ? '\u25b6 ' : ''}${nm(g, id)}`), el('small', {}, st.pos[i] ? `square ${st.pos[i]}` : 'start')))));
}

/** Race through the city. */
export function renderRace(body: HTMLElement, g: GameView, ctx: GamesCtx): void {
  const r = g.race!;
  body.append(el('p', {}, r.ended ? `Race over. Winner: ${r.winner ? nm(g, r.winner) : 'nobody'}` : 'Reach the glowing rings in order. Use a vehicle!'));
  if (!r.ended) body.append(el('p', { class: 'muted', id: 'race-time' }, `${Math.ceil(r.timeLeft)} s left`));
  const list = el('div', { class: 'list' });
  for (const p of [...g.players].sort((a, b) => (r.progress[b.id] ?? 0) - (r.progress[a.id] ?? 0)))
    list.append(el('div', { class: 'item', 'data-id': p.id } as never, p.id === ctx.selfId ? `${p.name} (you)` : p.name, el('small', {}, `${r.progress[p.id] ?? 0}/${r.total}`)));
  body.append(list);
}

/** Position of the next checkpoint for this player, or null. */
export function nextCheckpoint(g: GameView | undefined, selfId: string | null): [number, number] | null {
  if (!g?.race || g.status !== 'playing' || !selfId) return null;
  return RACE_POINTS[g.race.progress[selfId] ?? 0] ?? null;
}
