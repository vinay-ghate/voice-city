import { startApp } from './app';
import type { IceServer } from '@vc/shared';

let ice: IceServer[] | undefined;
if (process.env.ICE_SERVERS) {
  try { ice = JSON.parse(process.env.ICE_SERVERS); } catch { console.error('ICE_SERVERS is not valid JSON, using default STUN'); }
}
// Test hook: VC_TEST_DICE=6,3,4 makes Ludo dice follow this repeating sequence. Not set in production.
let dice: (() => number) | undefined;
if (process.env.VC_TEST_DICE) {
  const seq = process.env.VC_TEST_DICE.split(',').map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 6);
  let i = 0;
  if (seq.length) dice = () => seq[i++ % seq.length];
}
// Test hook: VC_PRACTICE_KILLS_PER_LEVEL=1 makes every knock-out a new practice level (normally 10). Not set in production.
const killsPerLevel = Number(process.env.VC_PRACTICE_KILLS_PER_LEVEL);
const app = await startApp({
  dice,
  practiceKillsPerLevel: Number.isInteger(killsPerLevel) && killsPerLevel >= 1 ? killsPerLevel : undefined,
  port: Number(process.env.PORT ?? 8080),
  host: process.env.HOST ?? '0.0.0.0',
  clientDist: process.env.CLIENT_DIST,
  ice,
});
console.log(`Voice City server listening on :${app.port}`);
const stop = () => app.close().then(() => process.exit(0));
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

