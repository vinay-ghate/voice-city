import type { ClientMsg, ServerMsg } from '@vc/shared';

export type NetStatus = 'connecting' | 'online' | 'offline';
export interface NetHandlers { onMsg: (m: ServerMsg) => void; onStatus: (s: NetStatus) => void; hello: () => ClientMsg }

/** WebSocket client that reconnects with backoff and re-sends the join message each time. */
export class Net {
  private ws?: WebSocket;
  private retry = 0;
  private timer = 0;
  private stopped = false;
  status: NetStatus = 'connecting';
  constructor(private url: string, private h: NetHandlers) {}

  static defaultUrl(): string {
    const q = new URLSearchParams(location.search).get('server');
    if (q) return q;
    // relative to the page, so it also works when the app is served under a path such as /voice-city/
    return new URL('ws', location.href).href.replace(/^http/, 'ws');
  }
  start() { this.stopped = false; this.open(); }
  stop() { this.stopped = true; clearTimeout(this.timer); this.ws?.close(); }
  private set(s: NetStatus) { this.status = s; this.h.onStatus(s); }
  private open() {
    this.set('connecting');
    let ws: WebSocket;
    try { ws = new WebSocket(this.url); } catch { this.schedule(); return; }
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; this.set('online'); ws.send(JSON.stringify(this.h.hello())); };
    ws.onmessage = (e) => { try { this.h.onMsg(JSON.parse(e.data as string)); } catch { /* ignore bad frame */ } };
    ws.onclose = () => { if (this.ws === ws) { this.set('offline'); this.schedule(); } };
    ws.onerror = () => ws.close();
  }
  private schedule() {
    if (this.stopped) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.open(), Math.min(8000, 500 * 2 ** this.retry++));
  }
  send(m: ClientMsg) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
}

