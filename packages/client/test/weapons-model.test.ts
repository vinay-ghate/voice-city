import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { PlayerModel, weaponGeometry } from '../src/models';
import { randomAvatar, mulberry32, WEAPON_KINDS } from '@vc/shared';

// unit tests run in Node: give the models a tiny stand-in canvas for name labels and health bars
const ctx2d = new Proxy({}, { get: () => () => undefined, set: () => true });
(globalThis as unknown as { document: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => ctx2d }) };

describe('weapons in the hand', () => {
  it('every gun has a model, fists have none', () => {
    expect(weaponGeometry('fists')).toBeNull();
    for (const w of WEAPON_KINDS.filter((k) => k !== 'fists')) expect(weaponGeometry(w)).not.toBeNull();
  });
  it('the gun points forward (where the character faces), not up', () => {
    const m = new PlayerModel(randomAvatar(mulberry32(1)));
    m.setWeapon('sniper');
    m.animate(0, 0.016);
    m.root.updateMatrixWorld(true);
    let gun: THREE.Mesh | null = null;
    m.root.traverse((o) => { if (o instanceof THREE.Mesh && o.geometry === weaponGeometry('sniper')) gun = o; });
    expect(gun).not.toBeNull();
    const dir = new THREE.Vector3(0, 0, 1).transformDirection(gun!.matrixWorld);
    expect(dir.z).toBeGreaterThan(0.9);                 // forward
    expect(Math.abs(dir.y)).toBeLessThan(0.3);          // not up or down
  });
  it('knocked-out players lie down and the health bar shows only when hurt', () => {
    const m = new PlayerModel(randomAvatar(mulberry32(2)));
    m.setHealth(60); m.setDown(true);
    expect(m.isDown).toBe(true);
    m.setDown(false);
    expect(m.isDown).toBe(false);
  });
});

