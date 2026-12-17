import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import WebSocket from 'ws';
import { startApp, App } from '../src/app';
import type { ServerMsg } from '@vc/shared';

let app: App | undefined;
afterEach(async () => { await app?.close(); app = undefined; });

const get = (port: number, p: string) => new Promise<{ status: number; body: string }>((res, rej) => {
  http.get({ port, host: '127.0.0.1', path: p }, (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res({ status: r.statusCode ?? 0, body: b })); }).on('error', rej);
});
function open(port: number) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const msgs: ServerMsg[] = [];
  ws.on('message', (d) => msgs.push(JSON.parse(d.toString())));
  const ready = new Promise<void>((r) => ws.on('open', () => r()));
  const waitFor = async (pred: (m: ServerMsg) => boolean) => {
    for (let i = 0; i < 100; i++) { const m = msgs.find(pred); if (m) return m; await new Promise((r) => setTimeout(r, 20)); }
    throw new Error('timeout waiting for message');
  };
  return { ws, msgs, ready, waitFor };
}

describe('server app', () => {
  it('serves /health', async () => {
    app = await startApp({ port: 0, host: '127.0.0.1' });
    const r = await get(app.port, '/health');
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body)).toMatchObject({ ok: true, players: 0 });
  });
  it('two websocket clients share one city and get snapshots', async () => {
    app = await startApp({ port: 0, host: '127.0.0.1', tickHz: 30 });
    const a = open(app.port), b = open(app.port);
    await Promise.all([a.ready, b.ready]);
    a.ws.send(JSON.stringify({ t: 'join', avatar: { name: 'Ann', age: 20, gender: 'female' } }));
    const wa = await a.waitFor((m) => m.t === 'welcome');
    b.ws.send(JSON.stringify({ t: 'join', avatar: { name: 'Bob', age: 33, gender: 'male' } }));
    await b.waitFor((m) => m.t === 'welcome');
    const joined = await a.waitFor((m) => m.t === 'joined');
    expect(joined.t === 'joined' && joined.player.avatar.name).toBe('Bob');
    b.ws.send(JSON.stringify({ t: 'state', state: { x: 10, z: 10, ry: 0, v: 'bike', s: 5 } }));
    const snap = await a.waitFor((m) => m.t === 'snap' && m.p.some((r) => r[4] === 'bike'));
    expect(snap.t).toBe('snap');
    expect(wa.t === 'welcome' && wa.id).toBeTruthy();
    expect((await get(app.port, '/health')).body).toContain('"players":2');
    a.ws.close(); b.ws.close();
  });
  it('ignores malformed frames without dropping the connection', async () => {
    app = await startApp({ port: 0, host: '127.0.0.1' });
    const a = open(app.port); await a.ready;
    a.ws.send('not json'); a.ws.send('{"t":"state"}');
    a.ws.send(JSON.stringify({ t: 'join', avatar: {} }));
    await a.waitFor((m) => m.t === 'welcome');
    a.ws.close();
  });
  it('serves static files with SPA fallback and blocks path traversal', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vc-'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<h1>city</h1>');
    fs.mkdirSync(path.join(dir, 'assets')); fs.writeFileSync(path.join(dir, 'assets', 'a.js'), 'x');
    fs.writeFileSync(path.join(os.tmpdir(), 'secret-vc.txt'), 'secret');
    app = await startApp({ port: 0, host: '127.0.0.1', clientDist: dir });
    expect((await get(app.port, '/')).body).toContain('city');
    expect((await get(app.port, '/some/route')).body).toContain('city');
    expect((await get(app.port, '/assets/a.js')).body).toBe('x');
    const t = await get(app.port, '/..%2fsecret-vc.txt');
    expect(t.body).not.toContain('secret');
  });
});
