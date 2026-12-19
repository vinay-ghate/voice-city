import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { Bullets, BULLET_SPEED, PELLETS, bulletLifeMs, bulletPos } from '../src/bullets';
import { WEAPON_KINDS } from '@vc/shared';
import { WEAPON_KEYS, keyOf } from '../src/combat';

describe('bullet flight', () => {
  it('every gun has a speed; the sniper is fastest and the water blaster slowest', () => {
    for (const w of WEAPON_KINDS.filter((k) => k !== 'fists')) expect(BULLET_SPEED[w]).toBeGreaterThan(0);
    expect(BULLET_SPEED.sniper).toBeGreaterThan(BULLET_SPEED.pistol);
    expect(BULLET_SPEED.water).toBeLessThan(BULLET_SPEED.pistol);
    expect(PELLETS.shotgun).toBe(5);
  });
  it('flight time follows distance and speed', () => {
    expect(bulletLifeMs('pistol', 120)).toBeCloseTo(1000);
    expect(bulletLifeMs('sniper', 10)).toBeGreaterThanOrEqual(40);    // never too short to see
    expect(bulletLifeMs('fists', 2)).toBe(0);
  });
  it('a bullet starts at the gun, ends at the target and flies straight ahead', () => {
    const a = bulletPos(0, 0, 0, 20, 0), m = bulletPos(0, 0, 0, 20, 0.5), b = bulletPos(0, 0, 0, 20, 1);
    expect(a.z).toBeCloseTo(0.75); expect(b.z).toBeCloseTo(20); expect(m.z).toBeGreaterThan(a.z); expect(m.z).toBeLessThan(b.z);
    expect(Math.abs(a.x) + Math.abs(b.x)).toBeLessThan(1e-9);
    const east = bulletPos(0, 0, Math.PI / 2, 10, 1);
    expect(east.x).toBeCloseTo(10); expect(east.z).toBeCloseTo(0);
  });
  it('water drops fly in an arc', () => {
    expect(bulletPos(0, 0, 0, 10, 0.5, 1).y).toBeGreaterThan(bulletPos(0, 0, 0, 10, 0.5, 0).y + 0.9);
  });
});

describe('bullet pool', () => {
  it('spawns visible bullets that move, then vanish and leave an impact puff', () => {
    const scene = new THREE.Scene(), fx = new Bullets(scene);
    fx.spawn(0, 0, 0, 30, 'pistol', false, 0);
    expect(fx.activeBullets).toBe(1);
    expect(fx.activeEffects).toBe(1);                          // muzzle flash
    fx.update(50); const z1 = fx.positions()[0].z;
    fx.update(150); const z2 = fx.positions()[0].z;
    expect(z2).toBeGreaterThan(z1);
    fx.update(bulletLifeMs('pistol', 30) + 1);
    expect(fx.activeBullets).toBe(0);
    expect(fx.activeEffects).toBeGreaterThanOrEqual(1);       // impact puff
    fx.update(5000);
    expect(fx.activeEffects).toBe(0);
  });
  it('the shotgun throws a spray of five pellets; fists throw none', () => {
    const fx = new Bullets(new THREE.Scene());
    fx.spawn(0, 0, 0, 15, 'shotgun', true, 0);
    expect(fx.activeBullets).toBe(5);
    const xs = fx.positions().map((p) => p.x); fx.update(60);
    expect(new Set(fx.positions().map((p) => p.x.toFixed(3))).size).toBe(5);   // spread apart
    expect(xs.length).toBe(5);
    const fists = new Bullets(new THREE.Scene()); fists.spawn(0, 0, 0, 2, 'fists', true, 0);
    expect(fists.activeBullets).toBe(0); expect(fists.activeEffects).toBe(1);
  });
  it('reuses its pool instead of growing', () => {
    const scene = new THREE.Scene(), fx = new Bullets(scene, 8, 8);
    const before = scene.children.length;
    for (let i = 0; i < 50; i++) fx.spawn(0, 0, 0, 30, 'smg', false, i);
    expect(scene.children.length).toBe(before);
    expect(fx.activeBullets).toBeLessThanOrEqual(8);
  });
});

describe('weapon keys', () => {
  it('six weapons on 6, 7, 8, 9, 0 and minus, after the vehicle keys 1 to 5', () => {
    expect(['6', '7', '8', '9', '0', '-'].map((k) => WEAPON_KEYS[k])).toEqual(WEAPON_KINDS);
    expect(Object.keys(WEAPON_KEYS)).toHaveLength(6);
    expect(keyOf('sniper')).toBe('0');
    for (const k of ['1', '2', '3', '4', '5']) expect(WEAPON_KEYS[k]).toBeUndefined();
  });
});

