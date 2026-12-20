import { PRACTICE_MAX_LEVEL, RoomChoice, RoomInfo, normalizeRoomCode, roomLabel } from '@vc/shared';
import { el } from './ui';

/**
 * Which room you are in, and the Rooms panel. The room is remembered in the page address (?room=K7QM2), so a
 * reload or a reconnect brings you back, and the address is an invite link.
 */
export class RoomControl {
  current: RoomInfo = { kind: 'public' };
  /** what to ask for when (re)joining */
  choice: RoomChoice;
  /** set while a switch is on its way to the server */
  pending: RoomChoice['k'] | null = null;
  /** practice level, from the server */
  practice: { level: number; bots: number; kills: number; next: number } | null = null;

  constructor(private button: HTMLElement, private ask: (c: RoomChoice) => void) {
    const code = normalizeRoomCode(new URLSearchParams(location.search).get('room') ?? '');
    this.choice = code ? { k: 'code', code } : { k: 'public' };
    this.paint();
  }

  /** The server said where we are (welcome). Returns true when this is a different room than before. */
  arrived(room: RoomInfo): boolean {
    const changed = room.kind !== this.current.kind || room.code !== this.current.code || room.kind === 'practice';
    this.current = room; this.pending = null;
    if (room.kind !== 'practice') this.practice = null;
    this.choice = room.kind === 'private' && room.code ? { k: 'code', code: room.code } : room.kind === 'practice' ? { k: 'practice' } : { k: 'public' };
    const url = new URL(location.href);
    if (room.kind === 'private' && room.code) url.searchParams.set('room', room.code); else url.searchParams.delete('room');
    if (url.href !== location.href) history.replaceState(null, '', url.href);
    this.paint();
    return changed;
  }

  go(c: RoomChoice) { this.pending = c.k; this.ask(c); }
  /** the server refused (wrong code, full room): stop waiting */
  failed() { this.pending = null; }

  setPractice(level: number, bots: number, kills: number, next: number) {
    this.practice = { level, bots, kills, next };
    this.paint();
  }

  inviteLink(): string {
    const url = new URL(location.href);
    url.search = ''; url.hash = '';
    if (this.current.code) url.searchParams.set('room', this.current.code);
    return url.href;
  }

  private label(): string {
    return this.current.kind === 'practice' && this.practice ? `Practice L${this.practice.level}` : roomLabel(this.current);
  }

  private paint() {
    this.button.textContent = this.label();
    this.button.dataset.room = this.current.kind;
    this.button.setAttribute('aria-label', `Rooms: ${this.label()}`);
  }

  /** Rooms panel: where you are, and the ways to go somewhere else. */
  render(body: HTMLElement, toast: (msg: string) => void) {
    body.replaceChildren();
    const r = this.current;
    const here = r.kind === 'public' ? 'You are in the public city. Everyone can join it.'
      : r.kind === 'private' ? 'You are in a private room. Only people with the code can come in.'
        : 'You are practising against bots on your own. Every 10 bots you knock out, they get tougher. The ring around the fountain is safe.';
    body.append(el('p', { class: 'muted', id: 'room-here' }, here));
    if (r.kind === 'private' && r.code) {
      const copy = el('button', { type: 'button', id: 'room-copy' }, 'Copy invite link');
      copy.addEventListener('click', () => {
        const link = this.inviteLink();
        navigator.clipboard?.writeText(link).then(() => toast('Invite link copied'), () => toast(link));
      });
      body.append(el('div', { class: 'room-code-box' }, el('small', { class: 'muted' }, 'Room code'), el('b', { id: 'room-code' }, r.code), copy));
    }
    if (r.kind === 'practice' && this.practice) {
      const p = this.practice;
      const next = p.next ? `${p.next - p.kills} more knock-out${p.next - p.kills === 1 ? '' : 's'} to level ${p.level + 1}` : 'top level';
      body.append(el('div', { class: 'room-code-box', id: 'practice-box' },
        el('small', { class: 'muted' }, 'Level'), el('b', { id: 'practice-level' }, `${p.level} of ${PRACTICE_MAX_LEVEL}`),
        el('small', { class: 'muted' }, `${p.bots} bots \u00b7 ${next}`)));
    }
    const btn = (id: string, text: string, c: RoomChoice, disabled = false) => {
      const b = el('button', { type: 'button', id, disabled: disabled || this.pending !== null }, text);
      b.addEventListener('click', () => this.go(c));
      return b;
    };
    body.append(
      el('h3', { class: 'help-h' }, 'Go to'),
      el('div', { class: 'list' },
        el('div', { class: 'item' }, el('span', {}, 'Public city', el('br'), el('small', {}, 'Everyone can join')), btn('room-public', r.kind === 'public' ? 'Here' : 'Go', { k: 'public' }, r.kind === 'public')),
        el('div', { class: 'item' }, el('span', {}, 'New private room', el('br'), el('small', {}, 'You get a code to share')), btn('room-create', 'Create', { k: 'create' })),
        el('div', { class: 'item' }, el('span', {}, 'Practice with bots', el('br'), el('small', {}, 'Just you. Bots get tougher every 10 knock-outs')), btn('room-practice', r.kind === 'practice' ? 'Restart' : 'Start', { k: 'practice' }))),
    );
    const input = el('input', { type: 'text', id: 'room-code-input', placeholder: 'Code, e.g. K7QM2', maxLength: 7, autocomplete: 'off', spellcheck: false });
    input.setAttribute('autocapitalize', 'characters');
    const join = el('button', { type: 'submit', id: 'room-join', disabled: this.pending !== null }, 'Join');
    const form = el('form', { class: 'chat-form', id: 'room-join-form' }, input, join);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = normalizeRoomCode(input.value);
      if (!code) { toast('A room code has 5 letters and numbers'); input.focus(); return; }
      this.go({ k: 'code', code });
    });
    body.append(el('h3', { class: 'help-h' }, 'Join with a code'), form);
    if (this.pending) body.append(el('p', { class: 'muted', id: 'room-pending' }, 'Moving...'));
  }
}
