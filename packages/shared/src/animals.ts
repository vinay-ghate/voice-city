import { ROAD_CENTERS, mulberry32 } from './world';

export type AnimalKind = 'cow' | 'dog' | 'cat' | 'peacock';
export const ANIMAL_SOUND_TEXT: Record<AnimalKind, string> = { cow: 'Moo!', dog: 'Woof!', cat: 'Meow!', peacock: 'Pee-haw!' };

export interface Animal {
  id: number; kind: AnimalKind;
  /** home point; walks back and forth along (ax, az) or around a circle */
  x: number; z: number; ax: number; az: number; amp: number; speed: number; phase: number;
  circle: boolean; radius: number;
  period: number; offset: number;
}

const KINDS: AnimalKind[] = ['cow', 'dog', 'cat', 'peacock'];
const SPEED: Record<AnimalKind, number> = { cow: 0.5, dog: 1.6, cat: 1.1, peacock: 0.8 };

export function generateAnimals(count = 16, seed = 77): Animal[] {
  const r = mulberry32(seed);
  const out: Animal[] = [];
  for (let i = 0; i < count; i++) {
    const kind = KINDS[i % KINDS.length];
    const circle = i % 4 === 0;                         // some stroll around the plaza fountain
    const road = ROAD_CENTERS[Math.floor(r() * ROAD_CENTERS.length)];
    const alongX = r() < 0.5;
    const lane = (r() < 0.5 ? -1 : 1) * (3.5 + r() * 1.5);
    const along = (r() - 0.5) * 120;
    out.push({
      id: i, kind,
      x: circle ? 0 : alongX ? along : road + lane, z: circle ? 0 : alongX ? road + lane : along,
      ax: alongX ? 1 : 0, az: alongX ? 0 : 1,
      amp: 8 + r() * 14, speed: SPEED[kind] * (0.8 + r() * 0.4), phase: r() * 100,
      circle, radius: 6 + r() * 2.5,
      period: 22 + r() * 30, offset: r() * 100,
    });
  }
  return out;
}

/** Where an animal is at time t (seconds). Everyone computes the same answer, so all players see the same animals. */
export function animalPose(a: Animal, t: number): { x: number; z: number; ry: number } {
  if (a.circle) {
    const w = (a.speed / a.radius) * 0.9, ang = w * t + a.phase;
    return { x: Math.cos(ang) * a.radius, z: Math.sin(ang) * a.radius, ry: Math.atan2(-Math.sin(ang), Math.cos(ang)) };
  }
  const w = a.speed / a.amp, ph = w * t + a.phase;
  const d = Math.sin(ph) * a.amp, dir = Math.cos(ph) >= 0 ? 1 : -1;
  return { x: a.x + a.ax * d, z: a.z + a.az * d, ry: Math.atan2(a.ax * dir, a.az * dir) };
}

/** Pseudo-random 0..1 from two integers. */
const hash = (a: number, b: number) => { const r = mulberry32(a * 100003 + b * 7919 + 17); r(); return r(); };

/** The time (seconds) at which this animal calls in the current slot, or null if it stays quiet this slot. */
export function nextCall(a: Animal, t: number): { slot: number; at: number } | null {
  const slot = Math.floor((t + a.offset) / a.period);
  if (hash(a.id, slot) > 0.7) return null;
  return { slot, at: slot * a.period - a.offset + (0.1 + 0.8 * hash(a.id + 500, slot)) * a.period };
}
