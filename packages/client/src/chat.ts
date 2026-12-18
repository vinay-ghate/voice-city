import type { ChatMsg } from '@vc/shared';
import { CHAT_MAX } from '@vc/shared';
import { el, Hud } from './ui';

const KEEP = 100;

/** Global chat panel. Messages are shown as plain text, never as HTML. */
export class Chat {
  private msgs: ChatMsg[] = [];
  private unread = 0;
  private list: HTMLElement | null = null;
  private badge = document.getElementById('chatBadge')!;

  constructor(private hud: Hud, private selfId: () => string | null, private muted: ReadonlySet<string>, private send: (text: string) => void) {}

  get messages(): readonly ChatMsg[] { return this.msgs; }
  get unreadCount() { return this.unread; }
  get isOpen() { return this.hud.panelId === 'chat'; }

  reset(history: ChatMsg[]) {
    this.msgs = history.filter((m) => !this.muted.has(m.from)).slice(-KEEP);
    this.unread = 0; this.paintBadge();
    if (this.isOpen) this.open();
  }

  push(m: ChatMsg) {
    if (this.muted.has(m.from)) return;
    this.msgs.push(m); if (this.msgs.length > KEEP) this.msgs.shift();
    if (this.isOpen && this.list) { this.append(m); }
    else { this.unread++; this.paintBadge(); }
  }

  toggle() { if (this.isOpen) this.hud.closePanel(); else this.open(); }

  open() {
    this.hud.openPanel('chat', 'Global chat', (body) => {
      const list = el('div', { class: 'chat-list', id: 'chat-list' });
      list.setAttribute('role', 'log'); list.setAttribute('aria-live', 'polite');
      this.list = list;
      if (!this.msgs.length) list.append(el('p', { class: 'muted', id: 'chat-empty' }, 'No messages yet. Say hello!'));
      for (const m of this.msgs) this.append(m, false);
      const input = el('input', { type: 'text', id: 'chat-input', maxLength: CHAT_MAX, placeholder: 'Say something kind' });
      input.setAttribute('autocomplete', 'off'); input.setAttribute('aria-label', 'Chat message');
      const sendBtn = el('button', { type: 'submit', id: 'chat-send' }, 'Send');
      const form = el('form', { class: 'chat-form' }, input, sendBtn);
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = input.value.trim();
        if (text) { this.send(text); input.value = ''; }
      });
      body.append(list, form);
      setTimeout(() => input.focus(), 0);
      list.scrollTop = list.scrollHeight;
    }, () => { this.list = null; });
    this.unread = 0; this.paintBadge();
  }

  private append(m: ChatMsg, scroll = true) {
    const list = this.list; if (!list) return;
    list.querySelector('#chat-empty')?.remove();
    const mine = m.from === this.selfId();
    const time = new Date(m.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const row = el('div', { class: `chat-row${mine ? ' mine' : ''}` }, el('b', {}, m.name), el('small', {}, ` ${time}`), el('div', { class: 'chat-text' }, m.text));
    row.dataset.id = String(m.id);
    list.append(row);
    if (scroll) list.scrollTop = list.scrollHeight;
  }

  private paintBadge() { this.badge.hidden = this.unread === 0; this.badge.textContent = this.unread > 9 ? '9+' : String(this.unread); }
}
