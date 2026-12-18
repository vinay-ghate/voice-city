export interface Box { x: number; z: number; w: number; d: number; h: number; c: number }
export const CITY = { half: 100, pitch: 40, blockSize: 28 };
export const ROAD_CENTERS = [-60, -20, 20, 60];
export const BLOCK_CENTERS = [-80, -40, 0, 40, 80];

/** Small deterministic PRNG so server and every client build the same city. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FOUNTAIN: Box = { x: 0, z: 0, w: 5, d: 5, h: 1.2, c: 0 };

export function generateBuildings(seed = 1337): Box[] {
  const r = mulberry32(seed);
  const out: Box[] = [];
  for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
    if (bx === 0 && bz === 0) continue;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const w = 7 + r() * 3, d = 7 + r() * 3, h = 5 + r() * r() * 22;
      out.push({ x: bx + sx * 7 + (r() - 0.5) * 2, z: bz + sz * 7 + (r() - 0.5) * 2, w, d, h, c: Math.floor(r() * 6) });
    }
  }
  return out;
}

export function generateTrees(seed = 4242): { x: number; z: number; s: number }[] {
  const r = mulberry32(seed);
  const out: { x: number; z: number; s: number }[] = [];
  for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
    if (bx === 0 && bz === 0) {
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; out.push({ x: Math.cos(a) * 10, z: Math.sin(a) * 10, s: 0.9 + r() * 0.5 }); }
      continue;
    }
    for (const k of [-10.5, -3.5, 3.5, 10.5]) {
      out.push({ x: bx + k, z: bz + 14.8, s: 0.7 + r() * 0.5 });
      out.push({ x: bx + k, z: bz - 14.8, s: 0.7 + r() * 0.5 });
      out.push({ x: bx + 14.8, z: bz + k, s: 0.7 + r() * 0.5 });
      out.push({ x: bx - 14.8, z: bz + k, s: 0.7 + r() * 0.5 });
    }
  }
  return out;
}

export const COLLIDERS: Box[] = [...generateBuildings(), FOUNTAIN];

export function clampToWorld(v: number, margin = 1): number {
  const m = CITY.half - margin;
  return Math.max(-m, Math.min(m, v));
}

/** Push a circle out of any overlapping boxes. Returns the corrected position. */
export function resolveCollisions(x: number, z: number, radius: number, boxes: Box[] = COLLIDERS): { x: number; z: number; hit: boolean } {
  let hit = false;
  for (const b of boxes) {
    const hx = b.w / 2, hz = b.d / 2;
    const cx = Math.max(b.x - hx, Math.min(x, b.x + hx));
    const cz = Math.max(b.z - hz, Math.min(z, b.z + hz));
    let dx = x - cx, dz = z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= radius * radius) continue;
    hit = true;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      x = cx + (dx / d) * radius; z = cz + (dz / d) * radius;
    } else {
      // centre inside the box: push out along the shallowest axis
      const px = hx - Math.abs(x - b.x), pz = hz - Math.abs(z - b.z);
      if (px < pz) x = b.x + Math.sign(x - b.x || 1) * (hx + radius); else z = b.z + Math.sign(z - b.z || 1) * (hz + radius);
    }
  }
  return { x: clampToWorld(x), z: clampToWorld(z), hit };
}

/** A random point on a road, so players start apart and find each other by exploring. */
export function randomSpawn(rng: () => number = Math.random): { x: number; z: number } {
  const c = ROAD_CENTERS[Math.floor(rng() * ROAD_CENTERS.length)];
  const o = (rng() - 0.5) * 2 * 90;
  return rng() < 0.5 ? { x: c + (rng() - 0.5) * 6, z: o } : { x: o, z: c + (rng() - 0.5) * 6 };
}

/**
 * Index of the building whose volume contains the point (used to hide windows and doors when the camera is inside
 * a building, because its walls are not drawn from the inside). -1 if none.
 */
export function buildingAt(x: number, y: number, z: number, boxes: Box[], margin = 0.3): number {
  if (y < -1) return -1;
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (y < b.h + 0.5 && Math.abs(x - b.x) < b.w / 2 + margin && Math.abs(z - b.z) < b.d / 2 + margin) return i;
  }
  return -1;
}
