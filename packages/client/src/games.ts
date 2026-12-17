import { GAME_MIN, GameAction, GameKind, GameView, LUDO_START, legalMoves } from '@vc/shared';
import { el } from './ui';
import { TRACK, ludoCell, rot } from './ludoBoard';

export interface GamesCtx { games: GameView[]; selfId: string | null; send: (a: GameAction) => void }
const LABEL: Record<GameKind, string> = { tag: 'Tag', ludo: 'Ludo' };
const COLOR_NAME = ['Sage', 'Blue', 'Sand', 'Rose'];
const SAFE = new Set<number>([...LUDO_START, ...LUDO_START.map((s) => (s + 8) % 52)]);

export const myGame = (games: GameView[], id: string | null) => games.find((g) => g.players.some((p) => p.id === id));
const nameIn = (g: GameView, id: string | null) => g.players.find((p) => p.id === id)?.name ?? 'Player';

export function renderGames(body: HTMLElement, ctx: GamesCtx): void {
  body.replaceChildren();
  const g = myGame(ctx.games, ctx.selfId);
  if (!g) return renderBrowse(body, ctx);
  body.append(el('div', { class: 'muted' }, `${LABEL[g.kind]} \u00b7 ${g.status}`));
  if (g.status === 'lobby') renderLobby(body, g, ctx);
  else if (g.kind === 'tag') renderTag(body, g);
  else renderLudo(body, g, ctx);
  const leave = el('button', { type: 'button', id: 'g-leave' }, g.status === 'playing' ? 'Leave game' : 'Leave');
  leave.addEventListener('click', () => ctx.send({ k: 'leave' }));
  body.append(el('div', { class: 'actions' }, leave));
}

function renderBrowse(body: HTMLElement, ctx: GamesCtx) {
  const mk = (kind: GameKind, text: string) => {
    const b = el('button', { type: 'button', id: `g-create-${kind}` }, text);
    b.addEventListener('click', () => ctx.send({ k: 'create', kind }));
    return b;
  };
  body.append(el('div', { class: 'actions' }, mk('tag', 'New Tag game'), mk('ludo', 'New Ludo game')));
  const open = ctx.games.filter((g) => g.status === 'lobby');
  if (!open.length) { body.append(el('p', { class: 'muted' }, 'No open games. Start one and others can join from this panel.')); return; }
  const list = el('div', { class: 'list' });
  for (const g of open) {
    const b = el('button', { type: 'button' }, 'Join'); b.dataset.join = g.id;
    b.addEventListener('click', () => ctx.send({ k: 'join', id: g.id }));
    list.append(el('div', { class: 'item' }, el('span', {}, `${LABEL[g.kind]} by ${nameIn(g, g.host)}`, el('br'), el('small', {}, `${g.players.length}/${g.max} players`)), b));
  }
  body.append(list);
}

function renderLobby(body: HTMLElement, g: GameView, ctx: GamesCtx) {
  const list = el('div', { class: 'list' });
  for (const p of g.players) list.append(el('div', { class: 'item' }, p.name, el('small', {}, p.id === g.host ? 'host' : '')));
  body.append(list);
  if (g.host === ctx.selfId) {
    const need = GAME_MIN[g.kind];
    const start = el('button', { type: 'button', id: 'g-start', disabled: g.players.length < need }, 'Start');
    start.addEventListener('click', () => ctx.send({ k: 'start' }));
    body.append(el('div', { class: 'actions' }, start), el('p', { class: 'muted' }, g.players.length < need ? `Waiting for at least ${need} players.` : 'Ready to start.'));
  } else body.append(el('p', { class: 'muted' }, 'Waiting for the host to start.'));
}

function renderTag(body: HTMLElement, g: GameView) {
  const t = g.tag; if (!t) return;
  body.append(el('p', {}, t.ended ? `Time is up. Winner: ${nameIn(g, t.winner)}` : `${nameIn(g, t.it)} is it. Get close to someone to pass it on.`));
  if (!t.ended) body.append(el('p', { class: 'muted', id: 'tag-time' }, `${Math.ceil(t.timeLeft)} s left`));
  const list = el('div', { class: 'list' });
  for (const p of g.players) list.append(el('div', { class: 'item' }, `${p.id === t.it ? '\u25cf ' : ''}${p.name}`, el('small', {}, `${t.scores[p.id] ?? 0} s safe`)));
  body.append(list);
}

function renderLudo(body: HTMLElement, g: GameView, ctx: GamesCtx) {
  const s = g.ludo; if (!s) return;
  const meSeat = s.players.indexOf(ctx.selfId ?? '');
  const myTurn = s.winner === null && s.turn === meSeat;
  const movable = myTurn && s.roll !== null ? legalMoves(s) : [];
  body.append(el('div', { class: 'item', id: 'ludo-status' },
    el('span', {}, s.winner !== null ? `Winner: ${nameIn(g, s.players[s.winner])}` : myTurn ? 'Your turn' : `${nameIn(g, s.players[s.turn])}'s turn`, el('br'), el('small', {}, s.log)),
    el('div', { class: 'die', id: 'ludo-die' }, s.roll === null ? '-' : String(s.roll))));

  const board = el('div', { class: 'board', id: 'ludo-board' });
  const kind = new Map<string, string>();
  for (let c = 0; c < 4; c++) {
    for (let x = 0; x < 6; x++) for (let y = 0; y < 6; y++) { const [rx, ry] = rot([x, y], c); kind.set(`${rx},${ry}`, `c${c}`); }
    for (let p = 51; p <= 55; p++) { const q = ludoCell(c, p); kind.set(`${q.x},${q.y}`, `c${c}`); }
    const st = TRACK[LUDO_START[c]]; kind.set(`${st[0]},${st[1]}`, `c${c} track`);
  }
  TRACK.forEach(([x, y], i) => { const k = `${x},${y}`; if (!kind.has(k)) kind.set(k, SAFE.has(i) ? 'track safe' : 'track'); else if (SAFE.has(i) && !kind.get(k)!.includes('safe')) kind.set(k, kind.get(k) + ' safe'); });
  for (let y = 0; y < 15; y++) for (let x = 0; x < 15; x++) board.append(el('div', { class: `cell ${kind.get(`${x},${y}`) ?? ''}` }));
  s.tokens.forEach((list, seat) => list.forEach((p, i) => {
    const c = ludoCell(s.colors[seat], p, i);
    const can = seat === meSeat && movable.includes(i);
    const t = el('button', { type: 'button', class: `tok t${s.colors[seat]}${can ? ' can' : ''}`, title: `${COLOR_NAME[s.colors[seat]]} token ${i + 1}` }, String(i + 1));
    t.style.gridColumn = String(c.x + 1); t.style.gridRow = String(c.y + 1);
    if (p >= 0 && p < 56) t.style.transform = `translate(${(i % 2) * 4 - 2}px, ${(i >> 1) * 4 - 2}px)`;
    t.dataset.seat = String(seat); t.dataset.token = String(i);
    if (can) t.addEventListener('click', () => ctx.send({ k: 'move', token: i }));
    else t.disabled = true;
    board.append(t);
  }));
  body.append(board);

  const roll = el('button', { type: 'button', id: 'ludo-roll', disabled: !(myTurn && s.roll === null) }, 'Roll dice');
  roll.addEventListener('click', () => ctx.send({ k: 'roll' }));
  body.append(el('div', { class: 'actions' }, roll));
  const legend = el('div', { class: 'list' });
  s.players.forEach((id, seat) => legend.append(el('div', { class: 'item' }, el('span', {}, `${seat === s.turn && s.winner === null ? '\u25b6 ' : ''}${nameIn(g, id)}`), el('small', {}, `${COLOR_NAME[s.colors[seat]]} \u00b7 ${s.tokens[seat].filter((p) => p === 56).length}/4 home`))));
  body.append(legend);
}

/** One-line summary for the HUD chip while playing. */
export function gameChip(g: GameView | undefined): string | null {
  if (!g || g.status === 'lobby') return null;
  const n = (id: string | null) => nameIn(g, id);
  if (g.tag) return g.tag.ended ? `Tag over. Winner: ${n(g.tag.winner)}` : `Tag: ${n(g.tag.it)} is it, ${Math.ceil(g.tag.timeLeft)} s`;
  if (g.ludo) return g.ludo.winner !== null ? `Ludo over. Winner: ${n(g.ludo.players[g.ludo.winner])}` : `Ludo: ${n(g.ludo.players[g.ludo.turn])}'s turn`;
  return null;
}
