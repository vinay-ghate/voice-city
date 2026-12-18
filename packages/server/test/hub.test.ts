import { describe, it, expect } from 'vitest';
import type { ServerMsg } from '@vc/shared';
import { Hub } from '../src/hub';

function client(hub: Hub) {
  const msgs: ServerMsg[] = [];
  const c = hub.connect((m) => msgs.push(m));
  const send = (o: unknown) => hub.handle(c, JSON.stringify(o));
  const of = <T extends ServerMsg['t']>(t: T) => msgs.filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
  return { c, msgs, send, of, join: (name = 'Tester') => send({ t: 'join', avatar: { name, age: 30, gender: 'female' } }) };
}
const hubWith = () => new Hub({ rng: () => 0.5, now: () => 0 });

describe('hub: joining', () => {
  it('everyone joins the same city and sees each other', () => {
    const hub = hubWith();
    const a = client(hub), b = client(hub);
    a.join('Ann'); b.join('Bob');
    expect(a.of('welcome')[0].players.map((p) => p.avatar.name)).toEqual(['Ann']);
    expect(b.of('welcome')[0].players.map((p) => p.avatar.name).sort()).toEqual(['Ann', 'Bob']);
    expect(a.of('joined')[0].player.avatar.name).toBe('Bob');
    expect(b.of('welcome')[0].ice.length).toBeGreaterThan(0);
    expect(hub.playerCount).toBe(2);
  });
  it('keeps age and gender sent by the client', () => {
    const hub = hubWith(); const a = client(hub); a.send({ t: 'join', avatar: { name: 'Z', age: 12, gender: 'male' } });
    const me = a.of('welcome')[0].players[0].avatar;
    expect(me.age).toBe(12); expect(me.gender).toBe('male');
  });
  it('ignores messages before join and double join', () => {
    const hub = hubWith(); const a = client(hub);
    a.send({ t: 'state', state: { x: 1, z: 1, ry: 0, v: 'walk', s: 0 } });
    hub.tick(1); expect(a.of('snap')).toHaveLength(0);
    a.join(); a.join();
    expect(a.of('welcome')).toHaveLength(1);
  });
  it('announces leaving', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    hub.disconnect(b.c);
    expect(a.of('left')[0].id).toBe(b.c.id);
    expect(hub.playerCount).toBe(1);
  });
  it('broadcasts avatar changes', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'avatar', avatar: { name: 'Renamed', age: 40, gender: 'nonbinary' } });
    expect(b.of('avatar')[0]).toMatchObject({ id: a.c.id, avatar: { name: 'Renamed', age: 40 } });
  });
});

describe('hub: state sync', () => {
  it('sends changed players in snapshots, then nothing until the keyframe', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'state', state: { x: 5, z: 6, ry: 1, v: 'car', s: 9 } });
    hub.tick(0.066);
    expect(b.of('snap')[0].p).toEqual([[a.c.id, 5, 6, 1, 'car', 9]]);
    hub.tick(0.066); expect(b.of('snap')).toHaveLength(1);
    hub.tick(2); expect(b.of('snap')).toHaveLength(2);
    expect(b.of('snap')[1].p.length).toBe(2);
  });
  it('drops invalid state and clamps out-of-world positions', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'state', state: { x: 'bad' } });
    hub.tick(0.066); expect(b.of('snap')).toHaveLength(0);
    a.send({ t: 'state', state: { x: 5000, z: 0, ry: 0, v: 'walk', s: 0 } });
    hub.tick(0.066); expect(b.of('snap')[0].p[0][1]).toBe(100);
  });
  it('rate limits floods', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    for (let i = 0; i < 1000; i++) a.send({ t: 'avatar', avatar: { name: 'n' + i } });
    expect(b.of('avatar').length).toBeLessThan(130);
  });
});

describe('hub: voice signaling', () => {
  it('routes signals only to the target with the sender id', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub), c = client(hub); a.join(); b.join(); c.join();
    a.send({ t: 'signal', to: b.c.id, data: { sdp: 'x' } });
    expect(b.of('signal')[0]).toEqual({ t: 'signal', from: a.c.id, data: { sdp: 'x' } });
    expect(c.of('signal')).toHaveLength(0);
    a.send({ t: 'signal', to: a.c.id, data: 1 }); a.send({ t: 'signal', to: 'nobody', data: 1 });
    expect(a.of('signal')).toHaveLength(0);
  });
});

describe('hub: games', () => {
  it('lobby flow: create, join, start', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join('A'); b.join('B');
    a.send({ t: 'game', a: { k: 'create', kind: 'ludo' } });
    const id = b.of('games').at(-1)!.list[0].id;
    a.send({ t: 'game', a: { k: 'start' } });
    expect(a.of('error').at(-1)!.msg).toMatch(/at least 2/);
    b.send({ t: 'game', a: { k: 'join', id } });
    expect(a.of('games').at(-1)!.list[0].players.map((p) => p.name)).toEqual(['A', 'B']);
    b.send({ t: 'game', a: { k: 'start' } });   // not host: ignored
    expect(b.of('games').at(-1)!.list[0].status).toBe('lobby');
    a.send({ t: 'game', a: { k: 'start' } });
    expect(b.of('games').at(-1)!.list[0].status).toBe('playing');
  });
  it('plays ludo turns, only the active player may roll', () => {
    const hub = new Hub({ rng: () => 0.99, now: () => 0 }); // dice always 6
    const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'game', a: { k: 'create', kind: 'ludo' } });
    b.send({ t: 'game', a: { k: 'join', id: 'g1' } });
    a.send({ t: 'game', a: { k: 'start' } });
    b.send({ t: 'game', a: { k: 'roll' } });
    expect(b.of('game')).toHaveLength(0);
    a.send({ t: 'game', a: { k: 'roll' } });
    expect(a.of('game').at(-1)!.game.ludo!.roll).toBe(6);
    a.send({ t: 'game', a: { k: 'move', token: 0 } });
    expect(b.of('game').at(-1)!.game.ludo!.tokens[0][0]).toBe(0);
    a.send({ t: 'game', a: { k: 'move', token: 0 } });  // no roll pending: ignored/err
  });
  it('tag: it player tags a nearby player', () => {
    const hub = new Hub({ rng: () => 0, now: () => 0 });
    const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'game', a: { k: 'create', kind: 'tag' } });
    b.send({ t: 'game', a: { k: 'join', id: 'g1' } });
    a.send({ t: 'game', a: { k: 'start' } });
    a.send({ t: 'state', state: { x: 0, z: 0, ry: 0, v: 'walk', s: 0 } });
    b.send({ t: 'state', state: { x: 1, z: 0, ry: 0, v: 'walk', s: 0 } });
    hub.tick(0.6);
    expect(b.of('game').at(-1)!.game.tag!.it).toBe(b.c.id);
  });
  it('removes empty games and cleans up on disconnect', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'game', a: { k: 'create', kind: 'tag' } });
    hub.disconnect(a.c);
    expect(b.of('games').at(-1)!.list).toEqual([]);
  });
  it('cannot join two games', () => {
    const hub = hubWith(); const a = client(hub); a.join();
    a.send({ t: 'game', a: { k: 'create', kind: 'tag' } });
    a.send({ t: 'game', a: { k: 'create', kind: 'ludo' } });
    expect(a.of('error')).toHaveLength(1);
  });
  it('uses an injected dice sequence', () => {
    const seq = [6, 2]; let i = 0;
    const hub = new Hub({ rng: () => 0.5, now: () => 0, dice: () => seq[i++ % seq.length] });
    const a = client(hub), b = client(hub); a.join(); b.join();
    a.send({ t: 'game', a: { k: 'create', kind: 'ludo' } });
    b.send({ t: 'game', a: { k: 'join', id: 'g1' } });
    a.send({ t: 'game', a: { k: 'start' } });
    a.send({ t: 'game', a: { k: 'roll' } });
    expect(a.of('game').at(-1)!.game.ludo!.roll).toBe(6);
  });

  it('gives a later player with the same name a number, and reports it in the welcome', () => {
    const hub = hubWith(); const a = client(hub), b = client(hub), c = client(hub);
    a.join('Twin'); b.join('twin'); c.join('Twin');
    expect(a.of('welcome')[0].players[0].avatar.name).toBe('Twin');
    const mine = (x: typeof a) => x.of('welcome')[0].players.find((p) => p.id === x.c.id)!.avatar.name;
    expect(mine(b)).toBe('twin 2');
    expect(mine(c)).toBe('Twin 3');
    expect(a.of('joined').map((j) => j.player.avatar.name)).toEqual(['twin 2', 'Twin 3']);
  });
});
