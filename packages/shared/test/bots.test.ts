import { describe, it, expect } from 'vitest';
import {
  PRACTICE_KILLS_PER_LEVEL, PRACTICE_MAX_LEVEL, killsForNextLevel, botSpawn, botThink, inSafeZone, lineOfSight, mulberry32, newBotMemory, practiceLevel, practiceSpec,
  COLLIDERS, WEAPONS,
} from '../src';

describe('practice difficulty', () => {
  it('starts at level 1 and goes up one level per 10 knock-outs, up to 10', () => {
    expect(PRACTICE_KILLS_PER_LEVEL).toBe(10);
    expect(practiceLevel(0)).toBe(1);
    expect(practiceLevel(9)).toBe(1);
    expect(practiceLevel(10)).toBe(2);
    expect(practiceLevel(19)).toBe(2);
    expect(practiceLevel(20)).toBe(3);
    expect(practiceLevel(55)).toBe(6);
    expect(practiceLevel(1000)).toBe(PRACTICE_MAX_LEVEL);
    expect(practiceLevel(-5)).toBe(1);
    expect(practiceLevel(3, 1)).toBe(4);
    expect(killsForNextLevel(1)).toBe(10);
    expect(killsForNextLevel(3)).toBe(30);
    expect(killsForNextLevel(PRACTICE_MAX_LEVEL)).toBe(0);
  });
  it('bot bullets are weak: 30% of normal damage at level 1, never more than 66%', () => {
    expect(practiceSpec(1).damageMul).toBe(0.3);
    expect(practiceSpec(10).damageMul).toBe(0.66);
    for (let l = 1; l <= PRACTICE_MAX_LEVEL; l++) expect(practiceSpec(l).damageMul).toBeLessThanOrEqual(0.66);
  });
  it('every level is at least as hard as the one before on every count, and clearly harder overall', () => {
    for (let l = 2; l <= PRACTICE_MAX_LEVEL; l++) {
      const a = practiceSpec(l - 1), b = practiceSpec(l);
      expect(b.bots).toBeGreaterThanOrEqual(a.bots);
      expect(b.speed).toBeGreaterThan(a.speed);
      expect(b.aimError).toBeLessThanOrEqual(a.aimError);
      expect(b.reactMs).toBeLessThanOrEqual(a.reactMs);
      expect(b.fireMul).toBeLessThanOrEqual(a.fireMul);
      expect(b.damageMul).toBeGreaterThan(a.damageMul);
      expect(b.armor).toBeLessThan(a.armor);
      expect(b.weapons.length).toBeGreaterThanOrEqual(a.weapons.length);
    }
    const first = practiceSpec(1), last = practiceSpec(10);
    expect(first).toMatchObject({ bots: 2, reactMs: 900, strafe: false, retreat: false, weapons: ['pistol'] });
    expect(last).toMatchObject({ bots: 6, strafe: true, retreat: true });
    expect(last.weapons).toEqual(['pistol', 'smg', 'shotgun', 'sniper']);
    expect(last.aimError).toBeLessThan(first.aimError / 3);
    expect(last.damageMul).toBeGreaterThan(first.damageMul * 2 - 0.01);
  });
});

describe('bot brain', () => {
  // an open stretch of road with nothing in between
  const me = { x: -20, z: -60, hp: 100, w: 'pistol' as const };
  const target = { x: -20, z: -45, alive: true };
  it('the test road is clear', () => expect(lineOfSight(me.x, me.z, target.x, target.z)).toBe(true));

  it('waits its reaction time after it first sees you, then shoots near you, never faster than its fire rate', () => {
    const spec = practiceSpec(1), rng = mulberry32(1), mem = newBotMemory(me.x, me.z);
    let shots: number[] = [], yaws: number[] = [];
    for (let t = 0; t <= 4000; t += 50) {
      const d = botThink(me, mem, target, spec, t, rng);
      if (d.shoot) { shots.push(t); yaws.push(d.yaw); }
    }
    expect(shots[0]).toBeGreaterThanOrEqual(spec.reactMs);
    for (let i = 1; i < shots.length; i++) expect(shots[i] - shots[i - 1]).toBeGreaterThanOrEqual(WEAPONS.pistol.rate * spec.fireMul);
    for (const y of yaws) expect(Math.abs(y)).toBeLessThanOrEqual(spec.aimError + 1e-9);   // straight ahead is yaw 0
    expect(shots.length).toBeGreaterThan(2);
  });

  it('higher levels react faster and aim tighter', () => {
    const run = (level: number) => {
      const spec = practiceSpec(level), rng = mulberry32(7), mem = newBotMemory(me.x, me.z);
      let first = -1, worst = 0;
      for (let t = 0; t <= 6000; t += 25) {
        const d = botThink(me, mem, target, spec, t, rng);
        if (d.shoot) { if (first < 0) first = t; worst = Math.max(worst, Math.abs(d.yaw)); }
      }
      return { first, worst };
    };
    const easy = run(1), hard = run(10);
    expect(hard.first).toBeLessThan(easy.first);
    expect(hard.worst).toBeLessThan(easy.worst);
  });

  it('walks toward you when far away and keeps its distance when close', () => {
    const spec = practiceSpec(1);
    const far = botThink({ ...me }, newBotMemory(me.x, me.z), { x: -20, z: 0, alive: true }, spec, 0, mulberry32(2));
    expect(far.dz).toBeGreaterThan(0.5);                           // target is toward +z
    const close = botThink({ ...me }, newBotMemory(me.x, me.z), { x: -20, z: -58, alive: true }, spec, 0, mulberry32(2));
    expect(close.dz).toBeLessThan(0);                              // backs off to pistol range
  });

  it('side-steps from level 2, and backs off to heal when hurt from level 4', () => {
    const s2 = botThink(me, newBotMemory(me.x, me.z), { x: -20, z: -49, alive: true }, practiceSpec(2), 0, mulberry32(3));
    expect(Math.abs(s2.dx)).toBeGreaterThan(0.5);                  // sideways is x here
    const hurt = botThink({ ...me, hp: 20 }, newBotMemory(me.x, me.z), target, practiceSpec(4), 0, mulberry32(3));
    expect(hurt.dz).toBeLessThan(0);
  });

  it('does not hunt or shoot you inside the safe zone, and never walks into it', () => {
    const spec = practiceSpec(10), mem = newBotMemory(15, 0);
    const d = botThink({ x: 15, z: 0, hp: 100, w: 'pistol' }, mem, { x: 2, z: 0, alive: true }, spec, 5000, mulberry32(4));
    expect(d.shoot).toBe(false);
    expect(inSafeZone(15 + d.dx * 2, 0 + d.dz * 2)).toBe(false);
  });

  it('ignores a knocked-out player', () => {
    const d = botThink(me, newBotMemory(me.x, me.z), { ...target, alive: false }, practiceSpec(10), 5000, mulberry32(5));
    expect(d.shoot).toBe(false);
  });

  it('does not shoot through buildings', () => {
    const b = COLLIDERS[0];
    const a = { x: b.x - b.w / 2 - 2, z: b.z }, t = { x: b.x + b.w / 2 + 2, z: b.z, alive: true };
    expect(lineOfSight(a.x, a.z, t.x, t.z)).toBe(false);
    const mem = newBotMemory(a.x, a.z);
    for (let now = 0; now < 3000; now += 50) expect(botThink({ ...a, hp: 100, w: 'sniper' }, mem, t, practiceSpec(10), now, mulberry32(6)).shoot).toBe(false);
  });

  it('spawns away from the player and outside the safe zone', () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 100; i++) {
      const p = botSpawn(rng, { x: -20, z: -20 });
      expect(inSafeZone(p.x, p.z)).toBe(false);
      expect(Math.hypot(p.x + 20, p.z + 20)).toBeGreaterThanOrEqual(30);
    }
  });
});
