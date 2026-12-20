import { describe, it, expect } from 'vitest';
import { ROOM_EMPTY_GRACE_MS, PRIVATE_ROOM_MAX, type ServerMsg } from '@vc/shared';
import { Rooms } from '../src/rooms';

function setup() {
  let t = 0;
  const rooms = new Rooms({ now: () => t, rng: Math.random });
  const client = () => {
    const msgs: ServerMsg[] = [];
    let closed = false;
    const s = rooms.session((m) => msgs.push(m), () => { closed = true; });
    const send = (o: unknown) => s.handle(JSON.stringify(o));
    const of = <T extends ServerMsg['t']>(k: T) => msgs.filter((m) => m.t === k) as Extract<ServerMsg, { t: T }>[];
    const join = (name: string, room?: unknown) => send({ t: 'join', avatar: { name, age: 30, gender: 'female' }, ...(room ? { room } : {}) });
    return { s, msgs, send, of, join, get closed() { return closed; } };
  };
  return { rooms, client, advance: (ms: number) => { t += ms; } };
}

describe('rooms', () => {
  it('joining without a room puts everyone in the public city together', () => {
    const { rooms, client } = setup();
    const a = client(), b = client();
    a.join('Ann'); b.join('Bob', { k: 'public' });
    expect(a.of('welcome')[0].room).toEqual({ kind: 'public' });
    expect(b.of('welcome')[0].players.map((p) => p.avatar.name).sort()).toEqual(['Ann', 'Bob']);
    expect(rooms.publicHub.playerCount).toBe(2);
  });

  it('create makes a private room with a 5 letter code; others join with the code; the public city does not see them', () => {
    const { rooms, client } = setup();
    const pub = client(); pub.join('Pat');
    const a = client(); a.join('Ann', { k: 'create' });
    const room = a.of('welcome')[0].room;
    expect(room.kind).toBe('private');
    expect(room.code).toMatch(/^[A-Z2-9]{5}$/);
    const b = client(); b.join('Bob', { k: 'code', code: ` ${room.code!.toLowerCase()} ` });   // typed loosely
    const wb = b.of('welcome')[0];
    expect(wb.room).toEqual(room);
    expect(wb.players.map((p) => p.avatar.name).sort()).toEqual(['Ann', 'Bob']);
    expect(a.of('joined').map((m) => m.player.avatar.name)).toEqual(['Bob']);
    expect(pub.of('joined')).toHaveLength(0);
    // chat stays inside the room
    b.send({ t: 'chat', text: 'secret hello' });
    expect(a.of('chat').map((m) => m.msg.text)).toEqual(['secret hello']);
    expect(pub.of('chat')).toHaveLength(0);
    expect(rooms.privates.size).toBe(1);
    expect(rooms.playerCount).toBe(3);
  });

  it('a wrong code gives an error; on first join it falls back to the public city, later it keeps you where you are', () => {
    const { rooms, client, advance } = setup();
    const a = client(); a.join('Ann', { k: 'code', code: 'ZZZZZ' });
    expect(a.of('error')[0].msg).toMatch(/No room with code ZZZZZ/);
    expect(a.of('welcome')[0].room.kind).toBe('public');
    const b = client(); b.join('Bob', { k: 'create' });
    advance(2000);
    b.join('Bob', { k: 'code', code: 'ZZZZZ' });
    expect(b.of('welcome')).toHaveLength(1);
    expect(rooms.privates.get(b.of('welcome')[0].room.code!)!.hub.playerCount).toBe(1);
  });

  it('switching rooms leaves the old room (others see you go) and welcomes you in the new one', () => {
    const { rooms, client, advance } = setup();
    const a = client(), b = client();
    a.join('Ann'); b.join('Bob');
    const bobId = b.of('welcome')[0].id;
    advance(2000);
    b.join('Bob', { k: 'create' });
    expect(a.of('left').map((m) => m.id)).toEqual([bobId]);
    expect(b.of('welcome')).toHaveLength(2);
    expect(b.of('welcome')[1].room.kind).toBe('private');
    expect(b.of('welcome')[1].id).not.toBe(bobId);
    expect(rooms.publicHub.playerCount).toBe(1);
    // back to public
    advance(2000);
    b.join('Bob', { k: 'public' });
    expect(b.of('welcome')[2].room.kind).toBe('public');
    expect(rooms.publicHub.playerCount).toBe(2);
  });

  it('you can switch right after arriving, but switching again too fast is refused', () => {
    const { client, advance } = setup();
    const a = client(); a.join('Ann');
    advance(10);
    a.join('Ann', { k: 'create' });                     // straight after the page loads: fine
    expect(a.of('welcome')).toHaveLength(2);
    advance(100);
    a.join('Ann', { k: 'public' });
    expect(a.of('error')[0].msg).toMatch(/Wait a moment/);
    expect(a.of('welcome')).toHaveLength(2);
    advance(1000);
    a.join('Ann', { k: 'public' });
    expect(a.of('welcome')).toHaveLength(3);
  });

  it('wrong codes are limited to 8 a minute, so room codes cannot be guessed', () => {
    const { client, advance } = setup();
    const host = client(); host.join('Host', { k: 'create' });
    const code = host.of('welcome')[0].room.code!;
    const a = client(); a.join('Ann');
    for (let i = 0; i < 8; i++) { advance(10); a.join('Ann', { k: 'code', code: i % 2 ? 'ZZZZZ' : 'YYYYY' }); }
    expect(a.of('error').filter((m) => /No room/.test(m.msg))).toHaveLength(8);
    advance(10);
    a.join('Ann', { k: 'code', code });                 // even the right code waits now
    expect(a.of('error').at(-1)!.msg).toMatch(/Too many wrong codes/);
    expect(a.of('welcome')).toHaveLength(1);
    advance(60_000);
    a.join('Ann', { k: 'code', code });
    expect(a.of('welcome').at(-1)!.room.code).toBe(code);
  });

  it('a full room refuses more people', () => {
    const { client } = setup();
    const host = client(); host.join('Host', { k: 'create' });
    const code = host.of('welcome')[0].room.code!;
    for (let i = 1; i < PRIVATE_ROOM_MAX; i++) client().join(`P${i}`, { k: 'code', code });
    const late = client(); late.join('Late', { k: 'code', code });
    expect(late.of('error')[0].msg).toMatch(/full/);
    expect(late.of('welcome')[0].room.kind).toBe('public');
  });

  it('an empty private room is removed after the grace time, not before', () => {
    const { rooms, client, advance } = setup();
    const a = client(); a.join('Ann', { k: 'create' });
    const code = a.of('welcome')[0].room.code!;
    a.s.close();
    rooms.tick(0.1);
    advance(ROOM_EMPTY_GRACE_MS - 1000); rooms.tick(0.1);
    expect(rooms.privates.has(code)).toBe(true);
    const b = client(); b.join('Bob', { k: 'code', code });        // still joinable during the grace time
    expect(b.of('welcome')[0].room.code).toBe(code);
    b.s.close();
    rooms.tick(0.1);
    advance(ROOM_EMPTY_GRACE_MS + 1); rooms.tick(0.1);
    expect(rooms.privates.has(code)).toBe(false);
  });

  it('messages before join are ignored, and a socket that spams them is closed', () => {
    const { client } = setup();
    const a = client();
    for (let i = 0; i < 10; i++) a.send({ t: 'chat', text: 'hi' });
    expect(a.msgs).toHaveLength(0);
    expect(a.closed).toBe(false);
    for (let i = 0; i < 40; i++) a.send({ t: 'horn' });
    expect(a.closed).toBe(true);
  });

  it('a bad room choice makes the join invalid', () => {
    const { client } = setup();
    const a = client();
    a.join('Ann', { k: 'code', code: 'O0O0O' });   // letters that are never used in codes
    a.join('Ann', { k: 'nope' });
    expect(a.msgs).toHaveLength(0);
  });
});
