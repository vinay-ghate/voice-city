import * as THREE from 'three';
import { ANIMAL_SOUND_TEXT, Animal, AnimalKind, animalPose, generateAnimals, nextCall } from '@vc/shared';
import { MAT, merged, nameLabel } from './models';
import { playAnimal } from './sounds';

type V3 = [number, number, number];
const BOX = new THREE.BoxGeometry(1, 1, 1);
const b = (c: string, p: V3, s: V3, r?: V3) => ({ g: BOX, c, p, s, r });

function animalGeometry(kind: AnimalKind): THREE.BufferGeometry {
  switch (kind) {
    case 'cow': return merged([
      b('#efe8da', [0, 1.0, 0], [0.8, 0.8, 1.55]), b('#7b6454', [0.41, 1.1, 0.1], [0.04, 0.4, 0.5]), b('#7b6454', [-0.41, 1.2, -0.3], [0.04, 0.35, 0.45]),
      b('#efe8da', [0, 1.2, 1.0], [0.5, 0.5, 0.5]), b('#d9b8a8', [0, 1.1, 1.3], [0.36, 0.28, 0.12]),
      b('#c9c1ae', [0.2, 1.52, 0.95], [0.07, 0.2, 0.07]), b('#c9c1ae', [-0.2, 1.52, 0.95], [0.07, 0.2, 0.07]),
      ...[[-0.28, 0.65], [0.28, 0.65], [-0.28, -0.6], [0.28, -0.6]].map(([x, z]) => b('#d9d0bd', [x, 0.3, z], [0.17, 0.6, 0.17])),
      b('#7b6454', [0, 1.0, -0.85], [0.07, 0.55, 0.07], [0.2, 0, 0]), b('#e3b9b0', [0, 0.62, -0.35], [0.22, 0.12, 0.24]),
    ]);
    case 'dog': return merged([
      b('#c9a47c', [0, 0.52, 0], [0.34, 0.34, 0.8]), b('#c9a47c', [0, 0.75, 0.5], [0.3, 0.3, 0.32]), b('#8a6a4d', [0.12, 0.92, 0.46], [0.08, 0.16, 0.1]), b('#8a6a4d', [-0.12, 0.92, 0.46], [0.08, 0.16, 0.1]),
      b('#3d4852', [0, 0.72, 0.67], [0.1, 0.08, 0.06]), b('#c9a47c', [0, 0.72, -0.5], [0.08, 0.08, 0.4], [-0.6, 0, 0]),
      ...[[-0.11, 0.3], [0.11, 0.3], [-0.11, -0.3], [0.11, -0.3]].map(([x, z]) => b('#b8946c', [x, 0.17, z], [0.1, 0.34, 0.1])),
    ]);
    case 'cat': return merged([
      b('#a3a7ad', [0, 0.4, 0], [0.27, 0.27, 0.6]), b('#a3a7ad', [0, 0.6, 0.38], [0.24, 0.22, 0.24]), b('#8c9096', [0.09, 0.76, 0.38], [0.07, 0.1, 0.05]), b('#8c9096', [-0.09, 0.76, 0.38], [0.07, 0.1, 0.05]),
      b('#8c9096', [0, 0.62, -0.45], [0.06, 0.06, 0.5], [0.9, 0, 0]),
      ...[[-0.09, 0.22], [0.09, 0.22], [-0.09, -0.22], [0.09, -0.22]].map(([x, z]) => b('#93979d', [x, 0.12, z], [0.08, 0.25, 0.08])),
    ]);
    case 'peacock': return merged([
      b('#5f8fa0', [0, 0.65, 0], [0.32, 0.36, 0.62]), b('#5f8fa0', [0, 1.0, 0.28], [0.1, 0.5, 0.1]), b('#4f7f90', [0, 1.3, 0.34], [0.15, 0.15, 0.22]), b('#b8a56a', [0, 1.28, 0.5], [0.04, 0.04, 0.1]),
      b('#7fa88a', [0, 1.46, 0.3], [0.03, 0.14, 0.03]),
      ...[-0.7, -0.35, 0, 0.35, 0.7].map((a, i) => b(i % 2 ? '#b6c48a' : '#7fa88a', [Math.sin(a) * 0.45, 0.95 + Math.cos(a) * 0.1, -0.9], [0.12, 0.9, 0.04], [0.5, 0, -a])),
      b('#9a8a6a', [-0.08, 0.2, 0.05], [0.04, 0.4, 0.04]), b('#9a8a6a', [0.08, 0.2, 0.05], [0.04, 0.4, 0.04]),
    ]);
  }
}

/** Wandering animals. Positions and call times are derived from the clock, so every player sees and hears the same thing. */
export class Animals {
  readonly list: Animal[] = generateAnimals();
  private meshes: THREE.Mesh[] = [];
  private lastSlot: number[] = [];
  private bubbles = new Map<number, { sprite: THREE.Sprite; until: number }>();
  /** Calls that were actually played (test hook). */
  played = 0;
  lastCall = '';
  constructor(private scene: THREE.Scene) {
    const geos = new Map<AnimalKind, THREE.BufferGeometry>();
    for (const a of this.list) {
      if (!geos.has(a.kind)) geos.set(a.kind, animalGeometry(a.kind));
      const m = new THREE.Mesh(geos.get(a.kind)!, MAT);
      scene.add(m); this.meshes.push(m); this.lastSlot.push(-1);
    }
  }
  /** Make animal i call now (test hook and used by the schedule). */
  call(i: number, px: number, pz: number, nowMs: number) {
    const a = this.list[i], m = this.meshes[i];
    const d = Math.hypot(m.position.x - px, m.position.z - pz);
    const vol = d >= 35 ? 0 : (1 - d / 35) ** 2 * 0.9;
    this.lastCall = a.kind;
    if (playAnimal(a.kind, vol)) this.played++;
    if (d < 45) {
      this.bubbles.get(i)?.sprite.removeFromParent();
      const s = nameLabel(ANIMAL_SOUND_TEXT[a.kind]); s.scale.set(1.5, 0.33, 1); s.position.set(0, a.kind === 'cow' ? 2.2 : a.kind === 'peacock' ? 1.9 : 1.3, 0);
      m.add(s); this.bubbles.set(i, { sprite: s, until: nowMs + 2400 });
    }
  }
  update(nowMs: number, px: number, pz: number) {
    const t = nowMs / 1000;
    this.list.forEach((a, i) => {
      const p = animalPose(a, t), m = this.meshes[i];
      m.position.set(p.x, Math.abs(Math.sin(t * a.speed * 4 + a.phase)) * 0.05, p.z);
      m.rotation.y = p.ry;
      const c = nextCall(a, t);
      if (c && t >= c.at && this.lastSlot[i] !== c.slot) {
        // only react to calls that just happened, not ones from before we joined
        if (t - c.at < 3) this.call(i, px, pz, nowMs);
        this.lastSlot[i] = c.slot;
      }
    });
    for (const [i, b] of this.bubbles) if (nowMs > b.until) { b.sprite.removeFromParent(); (b.sprite.material as THREE.SpriteMaterial).dispose(); this.bubbles.delete(i); }
  }
}
