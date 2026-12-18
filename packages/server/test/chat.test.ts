import { describe, it, expect } from 'vitest';
import { parseClientMsg, sanitizeChat, CHAT_MAX, CHAT_HISTORY } from '@vc/shared';
import type { ServerMsg } from '@vc/shared';
import { Hub } from '../src/hub';

describe('sanitizeChat', () => {
  it('trims, collapses whitespace and removes control characters', () => expect(sanitizeChat('  hi \n\t there\u0000 ')).toBe('hi there'));
  it('limits the length', () => expect(sanitizeChat('x'.repeat(1000))!.length).toBe(CHAT_MAX));
  it('rejects empty and non-string input', () => { for (const v of ['', '   ', '\n\n', 5, null, undefined, {}]) expect(sanitizeChat(v)).toBeNull(); });
  it('keeps unicode text (Hindi, emoji) and does not touch markup (it is rendered as text)', () => {
    expect(sanitizeChat('namaste \u0928\u092e\u0938\u094d\u0924\u0947 \ud83d\ude00')).toContain('\u0928\u092e\u0938\u094d\u0924\u0947');
    expect(sanitizeChat('<b>x</b>')).toBe('<b>x</b>');
  });
  it('is parsed from client messages', () => {
    expect(parseClientMsg('{"t":"chat","text":" yo "}')).toEqual({ t: 'chat', text: 'yo' });
    expect(parseClientMsg('{"t":"chat","text":"  "}')).toBeNull();
    expect(parseClientMsg('{"t":"chat"}')).toBeNull();
  });
});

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
  return { hub, mk, tick: (ms: number) => (clock += ms) };
}

describe('hub chat', () => {
  it('delivers a message to everyone, including the sender, with the sender name', () => {
    const { mk } = setup();
    const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.send({ t: 'chat', text: 'Namaste!' });
    for (const p of [a, b]) expect(p.of('chat')[0].msg).toMatchObject({ name: 'Asha', text: 'Namaste!', from: a.c.id });
  });
  it('ignores chat before joining', () => {
    const { mk } = setup();
    const a = mk('Asha'), b = mk('Bharat'); b.join();
    a.send({ t: 'chat', text: 'hi' });
    expect(b.of('chat')).toHaveLength(0);
  });
  it('rate limits fast senders but allows normal pace', () => {
    const { mk, tick } = setup();
    const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.send({ t: 'chat', text: 'one' }); a.send({ t: 'chat', text: 'two' });
    expect(b.of('chat')).toHaveLength(1);
    expect(a.of('error')[0].msg).toMatch(/slow/i);
    tick(700); a.send({ t: 'chat', text: 'three' });
    expect(b.of('chat').map((m) => m.msg.text)).toEqual(['one', 'three']);
  });
  it('late joiners get the recent history, capped', () => {
    const { mk, tick } = setup();
    const a = mk('Asha'); a.join();
    for (let i = 0; i < CHAT_HISTORY + 10; i++) { tick(700); a.send({ t: 'chat', text: `m${i}` }); }
    const b = mk('Bharat'); b.join();
    const hist = b.of('welcome')[0].chat;
    expect(hist).toHaveLength(CHAT_HISTORY);
    expect(hist[hist.length - 1].text).toBe(`m${CHAT_HISTORY + 9}`);
  });
  it('drops invalid chat', () => {
    const { mk } = setup();
    const a = mk('Asha'), b = mk('Bharat'); a.join(); b.join();
    a.send({ t: 'chat', text: '   ' }); a.send({ t: 'chat', text: 42 });
    expect(b.of('chat')).toHaveLength(0);
  });
});
