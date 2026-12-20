import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { IceServer } from '@vc/shared';
import { Rooms } from './rooms';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.map': 'application/json', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export interface AppOptions { port?: number; host?: string; clientDist?: string; ice?: IceServer[]; tickHz?: number; dice?: () => number; practiceKillsPerLevel?: number }
export interface App { port: number; rooms: Rooms; close: () => Promise<void> }

export function startApp(o: AppOptions = {}): Promise<App> {
  const root = o.clientDist ? path.resolve(o.clientDist) : undefined;
  const rooms = new Rooms({ ice: o.ice, dice: o.dice, practiceKillsPerLevel: o.practiceKillsPerLevel });
  const started = Date.now();

  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/health') {
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      res.end(JSON.stringify({ ok: true, players: rooms.playerCount, rooms: rooms.privates.size, practice: rooms.practices.size, uptime: Math.round((Date.now() - started) / 1000) }));
      return;
    }
    if (!root) { res.writeHead(404).end('Client not built'); return; }
    let rel: string;
    try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
    let file = path.join(root, rel === '/' ? 'index.html' : rel);
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403).end(); return; }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404).end('Client not built'); return; }
    const ext = path.extname(file);
    const immutable = file.includes(`${path.sep}assets${path.sep}`);
    res.writeHead(200, { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' });
    fs.createReadStream(file).pipe(res);
  });

  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024 });
  const alive = new WeakSet<WebSocket>();
  wss.on('connection', (ws) => {
    alive.add(ws);
    ws.on('pong', () => alive.add(ws));
    const session = rooms.session((m) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)); }, () => ws.close());
    ws.on('message', (data) => session.handle(data.toString()));
    ws.on('close', () => session.close());
    ws.on('error', () => ws.terminate());
  });

  const hz = o.tickHz ?? 15;
  let last = Date.now();
  const tick = setInterval(() => { const n = Date.now(); rooms.tick((n - last) / 1000); last = n; }, 1000 / hz);
  const beat = setInterval(() => {
    for (const ws of wss.clients) { if (!alive.has(ws)) { ws.terminate(); continue; } alive.delete(ws); ws.ping(); }
  }, 30000);

  return new Promise((resolve) => {
    server.listen(o.port ?? 8080, o.host ?? '0.0.0.0', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : (o.port ?? 8080);
      resolve({
        port, rooms,
        close: () => new Promise<void>((r) => {
          clearInterval(tick); clearInterval(beat);
          for (const ws of wss.clients) ws.terminate();
          wss.close(() => server.close(() => r()));
        }),
      });
    });
  });
}


