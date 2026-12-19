import { describe, it, expect } from 'vitest';
import { gateState, ScreenFacts } from '../src/screenGate';

const phone: ScreenFacts = { touch: true, fullscreenSupported: true, isFullscreen: false, standalone: false, portrait: false };

describe('phone screen gate', () => {
  it('desktop and laptops play straight away', () => {
    expect(gateState({ ...phone, touch: false, portrait: true })).toBe('none');
  });
  it('a phone asks for a tap to go full screen first', () => {
    expect(gateState(phone)).toBe('tap');
    expect(gateState({ ...phone, portrait: true })).toBe('tap');
  });
  it('in full screen it plays only in landscape', () => {
    expect(gateState({ ...phone, isFullscreen: true })).toBe('none');
    expect(gateState({ ...phone, isFullscreen: true, portrait: true })).toBe('rotate');
  });
  it('leaving full screen asks for the tap again', () => {
    expect(gateState({ ...phone, isFullscreen: false })).toBe('tap');
  });
  it('iPhone Safari (no full screen for pages) only enforces landscape', () => {
    const iphone = { ...phone, fullscreenSupported: false };
    expect(gateState({ ...iphone, portrait: true })).toBe('rotate');
    expect(gateState(iphone)).toBe('none');
  });
  it('opened from the home screen it is already full screen', () => {
    expect(gateState({ ...phone, standalone: true })).toBe('none');
    expect(gateState({ ...phone, standalone: true, portrait: true })).toBe('rotate');
  });
});
