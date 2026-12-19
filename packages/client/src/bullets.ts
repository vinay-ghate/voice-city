import * as THREE from 'three';
import type { WeaponKind } from '@vc/shared';

/** How fast the visible bullet travels (world units per second). The hit itself is decided by the server at once. */
export const BULLET_SPEED: Record<WeaponKind, number> = { fists: 0, pistol: 120, smg: 130, shotgun: 90, sniper: 260, water: 32 };
/** Visible pellets per shot: the shotgun throws a spray. */
export const PELLETS: Record<WeaponKind, number> = { fists: 0, pistol: 1, smg: 1, shotgun: 5, sniper: 1, water: 1 };
const COLOR: Record<WeaponKind, string> = { fists: '#c7b79a', pistol: '#f0d58a', smg: '#f0d58a', shotgun: '#f3c48f', sniper: '#f4f1e6', water: '#8fb7c9' };
const MUZZLE = 0.75, GUN_Y = 1.3, END_Y = 1.15;

/** How long a bullet takes to fly `dist` units, in ms (0 for fists). */
export function bulletLifeMs(w: WeaponKind, dist: number): number {
  const s = BULLET_SPEED[w];
  return s ? Math.max(40, (dist / s) * 1000) : 0;
}

/** Where a bullet is when it has covered share k (0..1) of its path. Water drops fly in an arc. */
export function bulletPos(x: number, z: number, yaw: number, dist: number, k: number, arc = 0): { x: number; y: number; z: number } {
  const t = Math.max(0, Math.min(1, k));
  const d = MUZZLE + (dist - MUZZLE) * t;
  return { x: x + Math.sin(yaw) * d, y: GUN_Y + (END_Y - GUN_Y) * t + Math.sin(t * Math.PI) * arc, z: z + Math.cos(yaw) * d };
}

interface Bullet { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; x: number; z: number; yaw: number; dist: number; t0: number; life: number; arc: number; impact: string | null }
interface Fx { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; t0: number; life: number; from: number; to: number; alpha: number }

/** Pooled bullets, muzzle flashes and impact puffs. No allocations per shot. */
export class Bullets {
  private bullets: Bullet[] = [];
  private fx: Fx[] = [];
  private slug = new THREE.BoxGeometry(0.07, 0.07, 0.6);
  private drop = new THREE.SphereGeometry(0.13, 6, 4);
  private ball = new THREE.SphereGeometry(1, 8, 6);

  constructor(scene: THREE.Scene, nBullets = 60, nFx = 40) {
    for (let i = 0; i < nBullets; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#f0d58a', transparent: true, opacity: 1, depthWrite: false });
      const mesh = new THREE.Mesh(this.slug, mat); mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
      this.bullets.push({ mesh, mat, x: 0, z: 0, yaw: 0, dist: 0, t0: 0, life: 0, arc: 0, impact: null });
    }
    for (let i = 0; i < nFx; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: '#fff2c4', transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(this.ball, mat); mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh);
      this.fx.push({ mesh, mat, t0: 0, life: 1, from: 0, to: 0, alpha: 0 });
    }
  }

  private puff(x: number, y: number, z: number, color: string, now: number, life: number, from: number, to: number, alpha: number) {
    const f = this.fx.find((q) => !q.mesh.visible) ?? this.fx[0];
    f.mesh.position.set(x, y, z); f.mat.color.set(color);
    f.t0 = now; f.life = life; f.from = from; f.to = to; f.alpha = alpha; f.mesh.visible = true;
  }

  /** A shot from (x, z) toward yaw that ends after `dist` (at a person if hit, otherwise at a wall or full range). */
  spawn(x: number, z: number, yaw: number, dist: number, w: WeaponKind, hit: boolean, now: number) {
    const fx = x + Math.sin(yaw) * MUZZLE, fz = z + Math.cos(yaw) * MUZZLE;
    if (w === 'fists') { this.puff(x + Math.sin(yaw) * 1.1, 1.2, z + Math.cos(yaw) * 1.1, hit ? '#c79a8f' : '#e6dfcf', now, 180, 0.1, 0.45, 0.8); return; }
    this.puff(fx, GUN_Y, fz, w === 'water' ? '#cfe3ea' : '#fff2c4', now, w === 'sniper' ? 110 : 70, 0.12, w === 'shotgun' ? 0.45 : 0.3, 0.95);   // muzzle flash
    const n = PELLETS[w];
    for (let i = 0; i < n; i++) {
      const b = this.bullets.find((q) => !q.mesh.visible) ?? this.bullets[0];
      const spread = n > 1 ? (i - (n - 1) / 2) * 0.05 : 0;
      b.x = x; b.z = z; b.yaw = yaw + spread; b.dist = dist * (n > 1 ? 0.92 + 0.16 * ((i * 37) % 7) / 7 : 1);
      b.t0 = now; b.life = bulletLifeMs(w, b.dist); b.arc = w === 'water' ? Math.min(1.2, dist * 0.04) : 0;
      b.impact = i === 0 ? (hit ? '#c79a8f' : w === 'water' ? '#a9c4cf' : '#d9d2c2') : null;
      b.mesh.geometry = w === 'water' ? this.drop : this.slug;
      b.mesh.scale.set(1, 1, w === 'sniper' ? 2.4 : w === 'shotgun' ? 0.6 : 1);
      b.mat.color.set(COLOR[w]); b.mat.opacity = 1;
      b.mesh.rotation.set(0, b.yaw, 0);
      const p = bulletPos(b.x, b.z, b.yaw, b.dist, 0, b.arc); b.mesh.position.set(p.x, p.y, p.z);
      b.mesh.visible = true;
    }
  }

  update(now: number) {
    for (const b of this.bullets) {
      if (!b.mesh.visible) continue;
      const k = (now - b.t0) / b.life;
      if (k >= 1) {
        b.mesh.visible = false;
        if (b.impact) { const p = bulletPos(b.x, b.z, b.yaw, b.dist, 1, 0); this.puff(p.x, p.y, p.z, b.impact, now, 220, 0.12, 0.6, 0.85); }
        continue;
      }
      const p = bulletPos(b.x, b.z, b.yaw, b.dist, k, b.arc);
      b.mesh.position.set(p.x, p.y, p.z);
    }
    for (const f of this.fx) {
      if (!f.mesh.visible) continue;
      const k = (now - f.t0) / f.life;
      if (k >= 1) { f.mesh.visible = false; continue; }
      f.mesh.scale.setScalar(f.from + (f.to - f.from) * k);
      f.mat.opacity = f.alpha * (1 - k);
    }
  }

  get activeBullets() { return this.bullets.filter((b) => b.mesh.visible).length; }
  get activeEffects() { return this.fx.filter((f) => f.mesh.visible).length; }
  /** Positions of flying bullets (test hook). */
  positions() { return this.bullets.filter((b) => b.mesh.visible).map((b) => ({ x: b.mesh.position.x, z: b.mesh.position.z })); }
}
