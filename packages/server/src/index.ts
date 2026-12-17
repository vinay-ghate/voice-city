import { startApp } from './app';
import type { IceServer } from '@vc/shared';

let ice: IceServer[] | undefined;
if (process.env.ICE_SERVERS) {
  try { ice = JSON.parse(process.env.ICE_SERVERS); } catch { console.error('ICE_SERVERS is not valid JSON, using default STUN'); }
}
const app = await startApp({
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? '0.0.0.0',
  clientDist: process.env.CLIENT_DIST,
  ice,
});
console.log(`Voice City server listening on :${app.port}`);
const stop = () => app.close().then(() => process.exit(0));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);
