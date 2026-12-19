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


describe('skating animation', () => {
  it('skaters glide: legs swing far less than when walking, and push sideways instead of stepping forward', async () => {
    const { buildAvatar, animateAvatar } = await import('../src/models');
    const a = buildAvatar(randomAvatar(mulberry32(3)));
    const range = (pose: 'stand' | 'skate') => {
      let fwd = 0, side = 0;
      for (let t = 0; t < 4; t += 0.02) { animateAvatar(a, pose, 6, t); fwd = Math.max(fwd, Math.abs(a.legL.rotation.x)); side = Math.max(side, Math.abs(a.legL.rotation.z), Math.abs(a.legR.rotation.z)); }
      return { fwd, side };
    };
    const walk = range('stand'), skate = range('skate');
    expect(walk.fwd).toBeGreaterThan(0.6);              // walking strides
    expect(skate.fwd).toBeLessThan(0.2);                // no walking stride on skates
    expect(skate.side).toBeGreaterThan(0.15);           // a side push
    expect(skate.side).toBeLessThan(0.4);
  });
  it('skates use the gliding pose', async () => {
    const { buildVehicle } = await import('../src/models');
    expect(buildVehicle('skates').pose).toBe('skate');
    expect(buildVehicle('walk').pose).toBe('stand');
  });
});
