import { AnimalKind } from '@vc/shared';
import { getAudioContext } from './audioCtx';

let master: GainNode | null = null;
function out(ctx: AudioContext): GainNode {
  if (!master) { master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination); }
  return master;
}

interface ToneOpts { type: OscillatorType; f0: number; f1?: number; fMid?: number; t0: number; dur: number; vol: number; band?: [number, number]; vibrato?: number }

function tone(ctx: AudioContext, o: ToneOpts) {
  const osc = ctx.createOscillator(), g = ctx.createGain(), filt = ctx.createBiquadFilter();
  osc.type = o.type;
  osc.frequency.setValueAtTime(o.f0, o.t0);
  if (o.fMid) osc.frequency.linearRampToValueAtTime(o.fMid, o.t0 + o.dur * 0.45);
  osc.frequency.linearRampToValueAtTime(o.f1 ?? o.f0, o.t0 + o.dur);
  filt.type = 'bandpass'; filt.frequency.value = o.band?.[0] ?? 1200; filt.Q.value = o.band?.[1] ?? 0.8;
  g.gain.setValueAtTime(0.0001, o.t0);
  g.gain.exponentialRampToValueAtTime(o.vol, o.t0 + Math.min(0.05, o.dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, o.t0 + o.dur);
  if (o.vibrato) { const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = o.vibrato; lg.gain.value = o.f0 * 0.03; lfo.connect(lg); lg.connect(osc.frequency); lfo.start(o.t0); lfo.stop(o.t0 + o.dur + 0.05); }
  osc.connect(filt); filt.connect(g); g.connect(out(ctx));
  osc.start(o.t0); osc.stop(o.t0 + o.dur + 0.05);
}

function noise(ctx: AudioContext, t0: number, dur: number, vol: number, freq: number) {
  const n = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
  const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(out(ctx)); src.start(t0);
}

/** Synthesised animal calls (no audio files). volume is 0..1. Returns false if audio is not running yet. */
export function playAnimal(kind: AnimalKind, volume: number): boolean {
  const ctx = getAudioContext();
  if (ctx.state !== 'running' || volume <= 0.01) return false;
  const t = ctx.currentTime + 0.02, v = Math.min(1, volume);
  switch (kind) {
    case 'dog':
      for (const dt of [0, 0.24]) { tone(ctx, { type: 'sawtooth', f0: 420, f1: 190, t0: t + dt, dur: 0.14, vol: 0.5 * v, band: [900, 1.2] }); noise(ctx, t + dt, 0.08, 0.25 * v, 1200); }
      break;
    case 'cat':
      tone(ctx, { type: 'triangle', f0: 470, fMid: 860, f1: 520, t0: t, dur: 0.75, vol: 0.45 * v, band: [1400, 1.6], vibrato: 7 });
      break;
    case 'cow':
      tone(ctx, { type: 'sawtooth', f0: 140, fMid: 118, f1: 92, t0: t, dur: 1.5, vol: 0.55 * v, band: [520, 1.1], vibrato: 5 });
      tone(ctx, { type: 'square', f0: 70, f1: 50, t0: t, dur: 1.4, vol: 0.12 * v, band: [200, 0.7] });
      break;
    case 'peacock':
      for (const dt of [0, 0.85]) tone(ctx, { type: 'sawtooth', f0: 700, fMid: 1350, f1: 880, t0: t + dt, dur: 0.6, vol: 0.4 * v, band: [1600, 3], vibrato: 9 });
      break;
  }
  return true;
}

/** A short thud for vehicle bumps. volume is 0..1. */
export function playBump(volume: number): boolean {
  const ctx = getAudioContext();
  if (ctx.state !== 'running' || volume <= 0.02) return false;
  const t = ctx.currentTime + 0.01, v = Math.min(1, volume);
  tone(ctx, { type: 'sine', f0: 140, f1: 50, t0: t, dur: 0.22, vol: 0.7 * v, band: [200, 0.5] });
  noise(ctx, t, 0.12, 0.35 * v, 500);
  return true;
}

/** Horn, bell or whistle depending on the vehicle. volume is 0..1. */
export function playHorn(kind: 'walk' | 'skates' | 'cycle' | 'bike' | 'car', volume: number): boolean {
  const ctx = getAudioContext();
  if (ctx.state !== 'running' || volume <= 0.02) return false;
  const t = ctx.currentTime + 0.01, v = Math.min(1, volume);
  switch (kind) {
    case 'car':
      tone(ctx, { type: 'square', f0: 349, f1: 349, t0: t, dur: 0.5, vol: 0.35 * v, band: [900, 0.9] });
      tone(ctx, { type: 'square', f0: 440, f1: 440, t0: t, dur: 0.5, vol: 0.35 * v, band: [900, 0.9] });
      break;
    case 'bike':
      for (const dt of [0, 0.22]) tone(ctx, { type: 'square', f0: 560, f1: 540, t0: t + dt, dur: 0.14, vol: 0.4 * v, band: [1100, 1.2] });
      break;
    case 'cycle':
      for (const dt of [0, 0.26]) { tone(ctx, { type: 'sine', f0: 2093, f1: 2093, t0: t + dt, dur: 0.5, vol: 0.4 * v, band: [2100, 6] }); tone(ctx, { type: 'sine', f0: 3136, f1: 3136, t0: t + dt, dur: 0.35, vol: 0.18 * v, band: [3100, 6] }); }
      break;
    default:
      tone(ctx, { type: 'sine', f0: 1700, f1: 2500, t0: t, dur: 0.3, vol: 0.4 * v, band: [2000, 3], vibrato: 18 });
  }
  return true;
}

/** Gunshot per weapon. volume is 0..1. */
export function playShot(w: 'fists' | 'pistol' | 'smg' | 'shotgun' | 'sniper' | 'water', volume: number): boolean {
  const ctx = getAudioContext();
  if (ctx.state !== 'running' || volume <= 0.02) return false;
  const t = ctx.currentTime + 0.005, v = Math.min(1, volume);
  switch (w) {
    case 'fists': noise(ctx, t, 0.07, 0.5 * v, 300); tone(ctx, { type: 'sine', f0: 120, f1: 60, t0: t, dur: 0.08, vol: 0.5 * v, band: [180, 0.6] }); break;
    case 'pistol': noise(ctx, t, 0.12, 0.7 * v, 1500); tone(ctx, { type: 'square', f0: 220, f1: 80, t0: t, dur: 0.09, vol: 0.35 * v, band: [600, 0.8] }); break;
    case 'smg': noise(ctx, t, 0.06, 0.5 * v, 1900); tone(ctx, { type: 'square', f0: 260, f1: 120, t0: t, dur: 0.05, vol: 0.25 * v, band: [700, 0.8] }); break;
    case 'shotgun': noise(ctx, t, 0.3, 0.9 * v, 700); tone(ctx, { type: 'sawtooth', f0: 110, f1: 40, t0: t, dur: 0.25, vol: 0.5 * v, band: [300, 0.6] }); break;
    case 'sniper': noise(ctx, t, 0.22, 0.8 * v, 2600); tone(ctx, { type: 'sawtooth', f0: 900, f1: 120, t0: t, dur: 0.3, vol: 0.3 * v, band: [1200, 0.9] }); break;
    case 'water': noise(ctx, t, 0.09, 0.35 * v, 3200); tone(ctx, { type: 'sine', f0: 600, f1: 900, t0: t, dur: 0.07, vol: 0.2 * v, band: [900, 2] }); break;
  }
  return true;
}

/** Small click when your shot lands. */
export function playHitMarker(): boolean {
  const ctx = getAudioContext(); if (ctx.state !== 'running') return false;
  tone(ctx, { type: 'triangle', f0: 1800, f1: 1500, t0: ctx.currentTime + 0.005, dur: 0.06, vol: 0.35, band: [1700, 3] });
  return true;
}
/** Thud when you get hit. */
export function playHurt(): boolean {
  const ctx = getAudioContext(); if (ctx.state !== 'running') return false;
  const t = ctx.currentTime + 0.005;
  tone(ctx, { type: 'sine', f0: 180, f1: 70, t0: t, dur: 0.18, vol: 0.6, band: [220, 0.6] }); noise(ctx, t, 0.1, 0.3, 400);
  return true;
}
/** Falling tones when you are knocked out. */
export function playKnockout(): boolean {
  const ctx = getAudioContext(); if (ctx.state !== 'running') return false;
  const t = ctx.currentTime + 0.01;
  for (const [i, f] of [523, 392, 262].entries()) tone(ctx, { type: 'triangle', f0: f, f1: f * 0.97, t0: t + i * 0.16, dur: 0.22, vol: 0.4, band: [f * 2, 1] });
  return true;
}
/** Rising chime when you knock someone out. */
export function playKill(): boolean {
  const ctx = getAudioContext(); if (ctx.state !== 'running') return false;
  const t = ctx.currentTime + 0.01;
  for (const [i, f] of [523, 659, 784].entries()) tone(ctx, { type: 'triangle', f0: f, f1: f, t0: t + i * 0.09, dur: 0.2, vol: 0.35, band: [f * 2, 1] });
  return true;
}
