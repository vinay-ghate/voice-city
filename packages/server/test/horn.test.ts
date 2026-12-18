import { describe, it, expect } from 'vitest';
import { parseClientMsg } from '@vc/shared';
import type { ServerMsg } from '@vc/shared';
import { Hub } from '../src/hub';

function setup() {
  let clock = 1000;
  const hub = new Hub({ rng: () => 0.5, now: () => clock });
  const mk = (name: string) => {
    const msgs: ServerMsg[] = [];
    const c = hub.connect((m) => msgs.push(m));
    const send = (o: unknown) => hub.handle(c, JSON.stringify(o));
    const of = <T extends ServerMsg['t']>(t: T) => msgs.filter((m) => m.t === t) as Extract<ServerMsg, { t: T }>[];
    return { c, send, of, join: () => send({ t: 'join', avatar: { name, age: 30, gender: 'male' } }) };
  };
  return { mk, tick: (ms: number) => (clock += ms) };
}

describe('horn', () => {
  it('is a valid client message', () => expect(parseClientMsg('{"t":"horn"}')).toEqual({ t: 'horn' }));
  it('is broadcast to everyone with the sender and the vehicle', () => {
    const { mk } = setup();
    const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.send({ t: 'state', state: { x: 0, z: 0, ry: 0, v: 'car', s: 0 } });
    a.send({ t: 'horn' });
    for (const p of [a, b]) expect(p.of('horn')[0]).toEqual({ t: 'horn', id: a.c.id, v: 'car' });
  });
  it('is limited to a few honks per second and ignored before joining', () => {
    const { mk, tick } = setup();
    const a = mk('Asha'), b = mk('Bharat'), ghost = mk('Ghost'); a.join(); b.join();
    ghost.send({ t: 'horn' });
    for (let i = 0; i < 20; i++) a.send({ t: 'horn' });
    expect(b.of('horn')).toHaveLength(1);
    tick(500); a.send({ t: 'horn' });
    expect(b.of('horn')).toHaveLength(2);
  });
});
