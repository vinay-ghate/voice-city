import { VEHICLES, dist2d } from '@vc/shared';
import type { Remote } from './remote';
import { el } from './ui';

/** Lists players by distance with a local mute toggle. */
export function renderPeople(body: HTMLElement, remotes: Map<string, Remote>, me: { x: number; z: number }, muted: Set<string>, speaking: (id: string) => boolean, onToggle: (id: string) => void, voiceText: (id: string) => string = () => ""): void {
  body.replaceChildren();
  if (!remotes.size) { body.append(el('p', { class: 'muted' }, 'Nobody else is here yet. Explore the city to find people.')); return; }
  const rows = [...remotes.values()].map((r) => ({ r, d: dist2d(me.x, me.z, r.pose.x, r.pose.z) })).sort((a, b) => a.d - b.d);
  const list = el('div', { class: 'list' });
  for (const { r, d } of rows) {
    if (r.bot) { list.append(el('div', { class: 'item', 'data-id': r.id } as never, el('span', {}, r.avatar.name, el('br'), el('small', {}, `practice bot \u00b7 ${Math.round(d)} m`)))); continue; }
    const isMuted = muted.has(r.id);
    const btn = el('button', { type: 'button', class: isMuted ? 'on' : '' }, isMuted ? 'Unmute' : 'Mute');
    btn.dataset.mute = r.id; btn.setAttribute('aria-pressed', String(isMuted));
    btn.addEventListener('click', () => onToggle(r.id));
    list.append(el('div', { class: 'item', 'data-id': r.id } as never,
      el('span', {}, `${speaking(r.id) ? '\u25cf ' : ''}${r.avatar.name}`, el('br'), el('small', {}, `${r.avatar.age} \u00b7 ${r.avatar.gender} \u00b7 ${VEHICLES[r.v].label} \u00b7 ${Math.round(d)} m${voiceText(r.id) ? " \u00b7 " + voiceText(r.id) : ""}`)), btn));
  }
  body.append(list);
}
