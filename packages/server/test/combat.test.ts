import { describe, it, expect } from 'vitest';
import { COLLIDERS, MAX_HP, RESPAWN_MS, SPAWN_PROTECT_MS, REGEN_DELAY_MS, WEAPONS, damageAt } from '@vc/shared';
import type { ServerMsg } from '@vc/shared';
import { Hub } from '../src/hub';

function setup() {
  let clock = 100000;
  const hub = new Hub({ rng: () => 0.5, now: () => clock });
  const mk = (name: string) => {
    const msgs: ServerMsg[] = [];
    const c = hub.connect((m) => msgs.push(m));
    const send = (o: unknown) => hub.handle(c, JSON.stringify(o));
    const of = <T extends ServerMsg['t']>(t: T) => msgs.filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
    const at = (x: number, z: number) => send({ t: 'state', state: { x, z, ry: 0, v: 'walk', s: 0 } });
    return { c, msgs, send, of, at, join: () => send({ t: 'join', avatar: { name, age: 30, gender: 'male' } }), info: () => c.player!.c };
  };
  const advance = (ms: number, tick = true) => { clock += ms; if (tick) hub.tick(ms / 1000); };
  /** two players 10 units apart on a road, past spawn protection, shooter armed */
  const duel = (w: string = 'pistol') => {
    const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.at(-20, -60); b.at(-20, -50);
    advance(SPAWN_PROTECT_MS + 10);
    a.send({ t: 'weapon', w });
    return { a, b };
  };
  return { hub, mk, advance, duel };
}

describe('combat: joining and weapons', () => {
  it('everyone starts with full health, fists and no score', () => {
    const { mk } = setup(); const a = mk('Asha'); a.join();
    expect(a.of('welcome')[0].players[0].c).toEqual({ hp: MAX_HP, kills: 0, deaths: 0, streak: 0, w: 'fists', alive: true });
  });
  it('changing weapon is shown to everyone', () => {
    const { mk } = setup(); const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.send({ t: 'weapon', w: 'shotgun' });
    expect(b.of('weapon')[0]).toEqual({ t: 'weapon', id: a.c.id, w: 'shotgun' });
    expect(a.info().w).toBe('shotgun');
  });
});

describe('combat: shooting', () => {
  it('a shot is broadcast with a tracer and damages the target by the weapon damage', () => {
    const { duel } = setup(); const { a, b } = duel('pistol');
    a.send({ t: 'shoot', yaw: 0 });
    expect(b.of('shot')[0]).toMatchObject({ id: a.c.id, w: 'pistol', hit: b.c.id, d: 10 });
    const dmg = damageAt('pistol', 10);
    expect(b.of('hp')[0]).toEqual({ t: 'hp', id: b.c.id, hp: MAX_HP - dmg, by: a.c.id, dmg });
    expect(b.info().hp).toBe(MAX_HP - dmg);
  });
  it('each weapon does different damage', () => {
    const results: Record<string, number> = {};
    for (const w of ['pistol', 'smg', 'shotgun', 'sniper', 'water']) {
      const { duel } = setup(); const { a, b } = duel(w);
      a.send({ t: 'shoot', yaw: 0 });
      results[w] = MAX_HP - b.info().hp;
    }
    expect(new Set(Object.values(results)).size).toBe(5);
    expect(results.sniper).toBeGreaterThan(results.pistol);
    expect(results.pistol).toBeGreaterThan(results.water);
  });
  it('fire rate is enforced on the server', () => {
    const { duel, advance } = setup(); const { a, b } = duel('sniper');
    a.send({ t: 'shoot', yaw: 0 }); a.send({ t: 'shoot', yaw: 0 }); a.send({ t: 'shoot', yaw: 0 });
    expect(b.of('shot')).toHaveLength(1);
    advance(WEAPONS.sniper.rate, false);
    a.send({ t: 'shoot', yaw: 0 });
    expect(b.of('shot')).toHaveLength(2);
  });
  it('aiming away misses but still shows the tracer', () => {
    const { duel } = setup(); const { a, b } = duel('pistol');
    a.send({ t: 'shoot', yaw: Math.PI });
    expect(b.of('shot')[0].hit).toBeNull();
    expect(b.info().hp).toBe(MAX_HP);
  });
  it('buildings block shots', () => {
    const { mk, advance } = setup(); const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    const box = COLLIDERS[0];
    a.at(box.x, box.z - box.d / 2 - 3); b.at(box.x, box.z + box.d / 2 + 3);
    advance(SPAWN_PROTECT_MS + 10); a.send({ t: 'weapon', w: 'sniper' });
    a.send({ t: 'shoot', yaw: 0 });
    expect(b.of('shot')[0].hit).toBeNull();
    expect(b.info().hp).toBe(MAX_HP);
  });
  it('new players are protected for a moment after spawning', () => {
    const { mk, advance } = setup(); const a = mk('Asha'); a.join(); a.at(-20, -60);
    advance(SPAWN_PROTECT_MS + 10); a.send({ t: 'weapon', w: 'pistol' });
    const b = mk('Bharat'); b.join(); b.at(-20, -50);
    a.send({ t: 'shoot', yaw: 0 });
    expect(b.info().hp).toBe(MAX_HP);
  });
  it('nobody can shoot from, or be hurt inside, the safe zone', () => {
    const { mk, advance } = setup(); const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    advance(SPAWN_PROTECT_MS + 10); a.send({ t: 'weapon', w: 'sniper' });
    a.at(0, -5); b.at(0, -30);                                  // shooter inside the plaza
    a.send({ t: 'shoot', yaw: Math.PI });
    expect(a.of('error').at(-1)!.msg).toMatch(/safe zone/);
    expect(b.info().hp).toBe(MAX_HP);
    a.at(0, -30); b.at(0, -5); advance(WEAPONS.sniper.rate, false); // target inside the plaza
    a.send({ t: 'shoot', yaw: 0 });
    expect(b.info().hp).toBe(MAX_HP);
  });
});

describe('combat: knock-outs, respawn and score', () => {
  const kill = (h: ReturnType<typeof setup>, a: ReturnType<ReturnType<typeof setup>['mk']>) => {
    a.send({ t: 'shoot', yaw: 0 }); h.advance(WEAPONS.sniper.rate, false); a.send({ t: 'shoot', yaw: 0 });
  };
  it('at zero health the target is knocked out, the killer scores, the victim gets a death', () => {
    const h = setup(); const { a, b } = h.duel('sniper');
    kill(h, a);
    expect(b.info()).toMatchObject({ hp: 0, alive: false, deaths: 1 });
    expect(a.info()).toMatchObject({ kills: 1, streak: 1 });
    expect(b.of('kill')[0]).toEqual({ t: 'kill', killer: a.c.id, victim: b.c.id, w: 'sniper', streak: 1 });
  });
  it('knocked-out players cannot shoot or move, then respawn somewhere with full health', () => {
    const h = setup(); const { a, b } = h.duel('sniper');
    kill(h, a);
    b.send({ t: 'weapon', w: 'pistol' }); b.send({ t: 'shoot', yaw: Math.PI });
    expect(a.of('shot').filter((s) => s.id === b.c.id)).toHaveLength(0);
    b.at(50, 50); expect(b.c.player!.state.x).toBe(-20);
    h.advance(RESPAWN_MS - 100);
    expect(b.info().alive).toBe(false);
    h.advance(200);
    expect(b.info()).toMatchObject({ alive: true, hp: MAX_HP, deaths: 1 });
    const r = a.of('respawn')[0];
    expect(r.id).toBe(b.c.id);
    expect(b.c.player!.state).toMatchObject({ x: r.x, z: r.z });
    expect(a.of('hp').at(-1)).toEqual({ t: 'hp', id: b.c.id, hp: MAX_HP });
  });
  it('kills stay after the killer dies; reconnecting starts from zero', () => {
    const h = setup(); const { a, b } = h.duel('sniper');
    kill(h, a);
    h.advance(RESPAWN_MS + SPAWN_PROTECT_MS + 100);
    // b takes revenge
    b.at(-20, -50); a.at(-20, -60); b.send({ t: 'weapon', w: 'sniper' });
    b.send({ t: 'shoot', yaw: Math.PI }); h.advance(WEAPONS.sniper.rate, false); b.send({ t: 'shoot', yaw: Math.PI });
    expect(a.info()).toMatchObject({ alive: false, kills: 1, deaths: 1, streak: 0 });
    expect(b.info()).toMatchObject({ kills: 1, deaths: 1 });
    // a closes the tab and comes back: a fresh score
    h.hub.disconnect(a.c);
    const again = h.mk('Asha'); again.join();
    expect(again.info()).toMatchObject({ kills: 0, deaths: 0 });
  });
  it('kill streaks count up and reset on death', () => {
    const h = setup(); const a = h.mk('Asha'); a.join(); a.at(-20, -60); h.advance(SPAWN_PROTECT_MS + 10); a.send({ t: 'weapon', w: 'sniper' });
    for (let i = 1; i <= 3; i++) {
      const v = h.mk(`V${i}`); v.join(); v.at(-20, -50); h.advance(SPAWN_PROTECT_MS + 10);
      kill(h, a); h.advance(WEAPONS.sniper.rate, false);
      h.hub.disconnect(v.c);
    }
    expect(a.info()).toMatchObject({ kills: 3, streak: 3 });
    expect(a.of('kill').map((k) => k.streak)).toEqual([1, 2, 3]);
  });
});

describe('combat: health regeneration', () => {
  it('health comes back slowly after a while without being hit, and is shared with others', () => {
    const h = setup(); const { a, b } = h.duel('pistol');
    a.send({ t: 'shoot', yaw: 0 });
    const hurt = b.info().hp;
    h.advance(REGEN_DELAY_MS - 1000);
    expect(b.info().hp).toBe(hurt);                              // too soon
    for (let i = 0; i < 20; i++) h.advance(100);                 // 2 more seconds
    expect(b.info().hp).toBeGreaterThan(hurt);
    expect(b.info().hp).toBeLessThan(MAX_HP);
    expect(a.of('hp').filter((m) => m.id === b.c.id && m.by === undefined).length).toBeGreaterThan(0);
    for (let i = 0; i < 100; i++) h.advance(100);
    expect(b.info().hp).toBe(MAX_HP);
    expect(a.of('hp').at(-1)).toEqual({ t: 'hp', id: b.c.id, hp: MAX_HP });
  });
});
