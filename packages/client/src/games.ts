import { GAME_KINDS, GAME_MIN, GameAction, GameKind, GameView, legalMoves } from '@vc/shared';
import { renderGrid, renderSnakes, renderRace } from './moreGames';
import { el } from './ui';
import { LUDO_COLORS, LUDO_NAMES, dieFace, ludoSvg } from './ludoSvg';

export { LABEL as GAME_LABEL };
export const nameInGame = (g: GameView, id: string | null) => g.players.find((p) => p.id === id)?.name ?? 'Player';
export interface GamesCtx { games: GameView[]; selfId: string | null; send: (a: GameAction) => void }
const LABEL: Record<GameKind, string> = { tag: 'Tag', ludo: 'Ludo', tictactoe: 'Tic-Tac-Toe', connect4: 'Connect Four', snakes: 'Snakes & Ladders', race: 'Race' };
const COLOR_NAME = LUDO_NAMES;

export const myGame = (games: GameView[], id: string | null) => games.find((g) => g.players.some((p) => p.id === id));
const nameIn = (g: GameView, id: string | null) => g.players.find((p) => p.id === id)?.name ?? 'Player';

export function renderGames(body: HTMLElement, ctx: GamesCtx): void {
  body.replaceChildren();
  const g = myGame(ctx.games, ctx.selfId);
  if (!g) return renderBrowse(body, ctx);
  body.append(el('div', { class: 'muted' }, `${LABEL[g.kind]} \u00b7 ${g.status}`));
  if (g.status === 'lobby') renderLobby(body, g, ctx);
  else if (g.kind === 'tag') renderTag(body, g);
  else if (g.kind === 'ludo') renderLudo(body, g, ctx);
  else if (g.grid) renderGrid(body, g, ctx);
  else if (g.snakes) renderSnakes(body, g, ctx);
  else if (g.race) renderRace(body, g, ctx);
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
  body.append(el('p', { class: 'muted' }, 'Start a game, or join an open one below.'), el('div', { class: 'actions' }, ...GAME_KINDS.map((k) => mk(k, LABEL[k]))));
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
  const roll = el('button', { type: 'button', id: 'ludo-roll', disabled: !(myTurn && s.roll === null) }, 'Roll');
  body.append(el('div', { class: 'item', id: 'ludo-status' },
    el('span', {}, s.winner !== null ? `Winner: ${nameIn(g, s.players[s.winner])}` : myTurn ? 'Your turn' : `${nameIn(g, s.players[s.turn])}'s turn`, el('br'), el('small', {}, s.log)),
    el('div', { class: 'die', id: 'ludo-die', title: s.roll === null ? 'Not rolled yet' : 'Rolled ' + s.roll }, dieFace(s.roll)), roll));

  if (meSeat >= 0) body.append(el('p', { class: 'muted' }, el('span', { class: 'you', style: 'background:' + LUDO_COLORS[s.colors[meSeat]] } as never), 'You play ' + COLOR_NAME[s.colors[meSeat]] + '. Roll a 6 to bring a token out.'));
  body.append(ludoSvg(s, meSeat, movable, (i) => ctx.send({ k: 'move', token: i })));

  roll.addEventListener('click', () => ctx.send({ k: 'roll' }));

  const legend = el('div', { class: 'list' });
  s.players.forEach((id, seat) => legend.append(el('div', { class: 'item' }, el('span', {}, `${seat === s.turn && s.winner === null ? '\u25b6 ' : ''}${nameIn(g, id)}`), el('small', {}, `${COLOR_NAME[s.colors[seat]]} \u00b7 ${s.tokens[seat].filter((p) => p === 56).length}/4 home`))));
  body.append(legend);
}

/** One-line summary for the HUD chip while playing. */
export function gameChip(g: GameView | undefined): string | null {
  if (!g || g.status === 'lobby') return null;
  const n = (id: string | null) => nameIn(g, id);
  const L = LABEL[g.kind];
  if (g.grid) return g.grid.winner !== null ? `${L} over. Winner: ${n(g.grid.players[g.grid.winner])}` : g.grid.draw ? `${L} over. Draw` : `${L}: ${n(g.grid.players[g.grid.turn])}'s turn`;
  if (g.snakes) return g.snakes.winner !== null ? `${L} over. Winner: ${n(g.snakes.players[g.snakes.winner])}` : `${L}: ${n(g.snakes.players[g.snakes.turn])}'s turn`;
  if (g.race) return g.race.ended ? `Race over. Winner: ${g.race.winner ? n(g.race.winner) : 'nobody'}` : `Race: ${Math.ceil(g.race.timeLeft)} s left`;
  if (g.tag) return g.tag.ended ? `Tag over. Winner: ${n(g.tag.winner)}` : `Tag: ${n(g.tag.it)} is it, ${Math.ceil(g.tag.timeLeft)} s`;
  if (g.ludo) return g.ludo.winner !== null ? `Ludo over. Winner: ${n(g.ludo.players[g.ludo.winner])}` : `Ludo: ${n(g.ludo.players[g.ludo.turn])}'s turn`;
  return null;
}
