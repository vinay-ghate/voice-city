import { describe, it, expect } from 'vitest';
import { MAX_HP, SPAWN_PROTECT_MS, WEAPONS, damageAt, inSafeZone, mulberry32, practiceSpec, type ServerMsg } from '@vc/shared';
import { Hub } from '../src/hub';
import { Rooms } from '../src/rooms';

function setup(seed = 1, killsPerLevel = 10) {
  let clock = 100000;
  const hub = new Hub({ rng: mulberry32(seed), now: () => clock, practice: { killsPerLevel }, room: { kind: 'practice' } });
  const msgs: ServerMsg[] = [];
  const c = hub.connect((m) => msgs.push(m));
  const send = (o: unknown) => hub.handle(c, JSON.stringify(o));
  const of = <T extends ServerMsg['t']>(t: T) => msgs.filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
  const bots = () => [...hub.conns.values()].filter((x) => x.bot);
  /** run the server for ms, ticking at 15 Hz like the real one */
  const run = (ms: number, each?: () => void) => { for (let t = 0; t < ms; t += 66) { clock += 66; hub.tick(0.066); each?.(); } };
  send({ t: 'join', avatar: { name: 'Learner', age: 30, gender: 'female' } });
  return { hub, c, send, of, bots, run, now: () => clock };
}

describe('practice mode', () => {
  it('bots appear when you arrive, marked as bots, and you get the level', () => {
    const { hub, of, bots } = setup();
    expect(bots()).toHaveLength(practiceSpec(1).bots);
    expect(hub.playerCount).toBe(1);                       // bots are not people
    const joined = of('joined').map((m) => m.player);
    expect(joined).toHaveLength(2);
    for (const p of joined) { expect(p.bot).toBe(true); expect(p.avatar.name).toMatch(/^Bot /); }
    expect(of('practice')[0]).toMatchObject({ level: 1, bots: 2 });
    expect(of('practice')[0]).toMatchObject({ kills: 0, next: 10 });
  });

  it('bots spawn away from you and roam the city instead of following you', () => {
    const { send, bots, run } = setup(2);
    const hide = () => send({ t: 'state', state: { x: 2, z: 2, ry: 0, v: 'walk', s: 0 } });   // in the safe zone: nobody hunts you
    hide();
    for (const b of bots()) expect(inSafeZone(b.player!.state.x, b.player!.state.z)).toBe(false);
    const travelled = new Map<string, number>(), last = new Map<string, { x: number; z: number }>();
    let near = 0, samples = 0;
    run(30000, () => {
      hide();
      for (const b of bots()) {
        const p = b.player!.state, q = last.get(b.id);
        if (q) travelled.set(b.id, (travelled.get(b.id) ?? 0) + Math.hypot(p.x - q.x, p.z - q.z));
        last.set(b.id, { x: p.x, z: p.z });
        samples++; if (Math.hypot(p.x - 2, p.z - 2) < 20) near++;
      }
    });
    for (const d of travelled.values()) expect(d).toBeGreaterThan(30);   // they keep walking around
    expect(near / samples).toBeLessThan(0.3);                            // and do not crowd around you
  });

  it('a bot that spots you nearby chases you, and only shoots after its reaction delay', () => {
    const { send, of, bots, run } = setup(2);
    const place = () => send({ t: 'state', state: { x: -20, z: -60, ry: 0, v: 'walk', s: 0 } });
    place();
    const b = bots()[0];
    b.player!.state = { ...b.player!.state, x: -20, z: -32 }; b.player!.c.w = 'pistol';   // 28 m: inside its 30 m sight
    b.bot!.engaged = false; b.bot!.seenAt = -1;
    run(800, place);
    expect(b.bot!.engaged).toBe(true);
    expect(Math.hypot(b.player!.state.x + 20, b.player!.state.z + 60)).toBeLessThan(26);   // came closer
    expect(of('shot').filter((m) => m.id === b.id)).toHaveLength(0);                       // not yet: 1.5 s delay
    run(6000, place);
    const shots = of('shot').filter((m) => m.id === b.id);
    expect(shots.length).toBeGreaterThan(0);
  });

  it('bots shoot you once they find you, with bot damage scaled by the level', () => {
    const { c, send, of, bots, run } = setup(3);
    const place = () => send({ t: 'state', state: { x: -20, z: -60, ry: 0, v: 'walk', s: 0 } });
    place();
    // put one bot on the same road, in pistol range, and wait out its spawn protection
    const b = bots()[0];
    b.player!.state = { ...b.player!.state, x: -20, z: -45 };
    b.player!.c.w = 'pistol';
    run(20000, place);
    const hits = of('hp').filter((m) => m.id === c.id && m.by && m.dmg);
    expect(hits.length).toBeGreaterThan(0);
    const spec1 = practiceSpec(1);
    const fromPistol = hits.filter((m) => m.by === b.id);
    expect(fromPistol.length).toBeGreaterThan(0);
    for (const h of fromPistol) {
      // level 1 or 2 during the run; damage is the pistol's at that distance times the level's factor
      expect(h.dmg!).toBeLessThan(WEAPONS.pistol.damage);
      expect(h.dmg!).toBeGreaterThanOrEqual(Math.round(damageAt('pistol', 15) * spec1.damageMul) - 2);
    }
  });

  it('bots do not shoot each other, and your hits on a bot are reduced by its armour', () => {
    const { c, send, of, bots, run, hub } = setup(4);
    void hub;
    const [b1, b2] = bots();
    b1.player!.state = { ...b1.player!.state, x: -20, z: -50 };
    b2.player!.state = { ...b2.player!.state, x: -20, z: -40 };
    send({ t: 'state', state: { x: 60, z: 90, ry: 0, v: 'walk', s: 0 } });   // far away
    run(4000);
    expect(of('hp').filter((m) => m.by === b1.id || m.by === b2.id).filter((m) => m.id !== c.id)).toHaveLength(0);
    // now you shoot b1 point blank with the shotgun
    send({ t: 'weapon', w: 'shotgun' });
    b1.player!.state = { ...b1.player!.state, x: -20, z: -57 }; b1.protectUntil = 0;
    send({ t: 'state', state: { x: -20, z: -60, ry: 0, v: 'walk', s: 0 } });
    c.protectUntil = 0;
    send({ t: 'shoot', yaw: 0 });
    const hit = of('hp').find((m) => m.id === b1.id && m.by === c.id)!;
    expect(hit).toBeTruthy();
    expect(hit.dmg).toBe(Math.max(1, Math.round(damageAt('shotgun', 3) * practiceSpec(1).armor)));
  });

  it('time alone does not raise the level; nobody can hurt you in the safe zone', () => {
    const { of, bots, run, send } = setup(5);
    const rest = () => send({ t: 'state', state: { x: 2, z: 2, ry: 0, v: 'walk', s: 0 } });
    rest();
    run(120_000, rest);
    expect(of('practice').map((m) => m.level)).toEqual([1]);
    expect(bots()).toHaveLength(practiceSpec(1).bots);
    expect(of('hp').filter((m) => m.dmg && m.by)).toHaveLength(0);
  });

  it('every 10 knock-outs is a new level with more bots; each knock-out reports progress', () => {
    const { c, of, bots, run, send } = setup(8);
    const heal = () => { c.player!.c.hp = 100; };          // this test is about levels, not about surviving
    const kill = () => {
      while (!bots().some((x) => x.player!.c.alive)) run(200, heal);
      const b = bots().find((x) => x.player!.c.alive)!;
      c.player!.state = { x: -20, z: -60, ry: 0, v: 'walk', s: 0 }; c.protectUntil = 0;
      b.player!.state = { ...b.player!.state, x: -20, z: -57 }; b.player!.c.hp = 1; b.protectUntil = 0;
      run(1700, heal);                                      // the sniper's fire rate
      b.player!.state = { ...b.player!.state, x: -20, z: -57 }; b.player!.c.hp = 1;
      send({ t: 'shoot', yaw: 0 });
      expect(b.player!.c.alive).toBe(false);
    };
    send({ t: 'weapon', w: 'sniper' });
    for (let i = 0; i < 9; i++) kill();
    expect(c.player!.c.kills).toBe(9);
    expect(of('practice').at(-1)).toMatchObject({ level: 1, kills: 9, next: 10 });
    kill();
    expect(of('practice').at(-1)).toMatchObject({ level: 2, kills: 10, next: 20 });
    for (let i = 0; i < 10; i++) kill();
    expect(of('practice').at(-1)).toMatchObject({ level: 3, kills: 20, next: 30 });
    run(100);
    expect(bots()).toHaveLength(practiceSpec(3).bots);
  });

  it('bot bullets are weak: a level 1 bot pistol does 30% of normal damage', () => {
    const { c, send, of, bots, run } = setup(9);
    const place = () => { c.player!.state = { x: -20, z: -60, ry: 0, v: 'walk', s: 0 }; };
    const b = bots()[0];
    send({ t: 'state', state: { x: -20, z: -60, ry: 0, v: 'walk', s: 0 } });
    run(15000, () => { place(); b.player!.state = { ...b.player!.state, x: -20, z: -50 }; b.player!.c.w = 'pistol'; });
    const hits = of('hp').filter((m) => m.id === c.id && m.by === b.id);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h.dmg).toBe(Math.max(1, Math.round(damageAt('pistol', 10) * 0.3)));
  });

  it('a knocked-out bot comes back after the respawn time, full health, away from you', () => {
    const { c, send, bots, run } = setup(6);
    const b = bots()[0];
    send({ t: 'state', state: { x: -20, z: -60, ry: 0, v: 'walk', s: 0 } });
    b.protectUntil = 0; c.protectUntil = 0;
    send({ t: 'weapon', w: 'pistol' });
    run(SPAWN_PROTECT_MS + 100);
    b.player!.state = { ...b.player!.state, x: -20, z: -58 }; b.player!.c.hp = 1;
    send({ t: 'shoot', yaw: 0 });
    expect(b.player!.c.alive).toBe(false);
    expect(c.player!.c.kills).toBe(1);
    run(3500);
    expect(b.player!.c.alive).toBe(true);
    expect(b.player!.c.hp).toBe(MAX_HP);
  });
});

describe('practice rooms', () => {
  it('each practice is a room of its own with bots, removed with its bots when you leave', () => {
    const rooms = new Rooms({ now: () => 0 });
    const msgs: ServerMsg[] = [];
    const s = rooms.session((m) => msgs.push(m));
    s.handle(JSON.stringify({ t: 'join', avatar: { name: 'Solo', age: 20, gender: 'male' }, room: { k: 'practice' } }));
    const w = msgs.find((m) => m.t === 'welcome') as Extract<ServerMsg, { t: 'welcome' }>;
    expect(w.room).toEqual({ kind: 'practice' });
    expect(rooms.practices.size).toBe(1);
    expect(rooms.publicHub.botCount).toBe(0);
    const s2 = rooms.session(() => {});
    s2.handle(JSON.stringify({ t: 'join', avatar: { name: 'Solo2', age: 20, gender: 'male' }, room: { k: 'practice' } }));
    expect(rooms.practices.size).toBe(2);                 // nobody shares a practice room
    expect(rooms.playerCount).toBe(2);
    s.close(); s2.close();
    rooms.tick(0.066);
    expect(rooms.practices.size).toBe(0);
  });
});
