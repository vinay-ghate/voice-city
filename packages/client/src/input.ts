import { VEHICLE_KINDS, VehicleKind } from '@vc/shared';

/** Fraction of the stick's width the thumb travels for full speed (smaller = more sensitive). */
export const JOY_REACH = 0.3;
/** Ignore tiny thumb wobble near the centre. */
export const JOY_DEAD = 0.08;

/**
 * Stick value for a thumb offset (dx, dy) in pixels and a travel radius in pixels: dead zone in the middle, then
 * rescaled so full speed is reached at the radius; never longer than 1. Pure, so it is unit tested.
 */
export function joyValue(dx: number, dy: number, radius: number): { x: number; y: number } {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6 || radius <= 0) return { x: 0, y: 0 };
  const m = Math.min(1, d / radius);
  const k = m <= JOY_DEAD ? 0 : (m - JOY_DEAD) / (1 - JOY_DEAD);
  return { x: (dx / d) * k, y: (dy / d) * k };
}

export interface InputHandlers { onVehicle: (k: VehicleKind) => void; onMic: () => void; onRotate: (dyaw: number, dpitch: number) => void; onZoom: (d: number) => void; onHorn?: () => void }

/** Keyboard, mouse-drag camera, wheel zoom, and a touch joystick. */
export class Input {
  private keys = new Set<string>();
  /** current stick value, x right and y down, each -1..1 */
  readonly joy = { x: 0, y: 0 };
  constructor(private canvas: HTMLElement, private h: InputHandlers, joystick: HTMLElement | null, joyZone: HTMLElement | null = null) {
    window.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (k >= '1' && k <= '5') this.h.onVehicle(VEHICLE_KINDS[Number(k) - 1]);
      if (k === 'm') this.h.onMic();
      if (k === 'h' && !e.repeat) this.h.onHorn?.();
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    // One pointer (mouse or finger) drags the camera; two fingers pinch to zoom.
    const ptrs = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const span = () => { const [a, b] = [...ptrs.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture?.(e.pointerId);
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (ptrs.size === 2) pinch = span();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = ptrs.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (ptrs.size === 1) this.h.onRotate(-dx * 0.006, dy * 0.004);
      else if (ptrs.size === 2) { const s = span(); this.h.onZoom((pinch - s) * 0.04); pinch = s; }
    });
    const up = (e: PointerEvent) => { ptrs.delete(e.pointerId); pinch = ptrs.size === 2 ? span() : 0; };
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.h.onZoom(Math.sign(e.deltaY) * 1.2); }, { passive: false });
    if (joystick) this.bindJoystick(joystick, joyZone);
  }
  /**
   * Floating stick: the stick jumps to wherever the left thumb lands (anywhere in the zone, the lower left of the
   * screen) and goes back to its resting place when the thumb lifts. It also works by touching the stick itself.
   */
  private bindJoystick(el: HTMLElement, zone: HTMLElement | null) {
    const knob = el.querySelector<HTMLElement>('.knob');
    let id = -1, cx = 0, cy = 0, radius = 40;
    const set = (e: PointerEvent) => {
      const v = joyValue(e.clientX - cx, e.clientY - cy, radius);
      this.joy.x = v.x; this.joy.y = v.y;
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy), s = d > radius ? radius / d : 1;
      if (knob) knob.style.transform = `translate(${dx * s}px, ${dy * s}px)`;
    };
    const start = (e: PointerEvent, target: HTMLElement) => {
      if (id !== -1) return;
      e.preventDefault();
      id = e.pointerId; target.setPointerCapture?.(id);
      el.style.transform = '';
      const r = el.getBoundingClientRect();                 // resting place
      radius = r.width * JOY_REACH;
      const half = r.width / 2, pad = 6;
      // centre the stick under the thumb, kept fully on screen
      cx = Math.max(half + pad, Math.min(innerWidth - half - pad, e.clientX));
      cy = Math.max(half + pad, Math.min(innerHeight - half - pad, e.clientY));
      el.style.transform = `translate(${cx - (r.left + half)}px, ${cy - (r.top + half)}px)`;
      el.classList.add('active');
      set(e);
    };
    const move = (e: PointerEvent) => { if (e.pointerId === id) set(e); };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      id = -1; this.joy.x = this.joy.y = 0;
      if (knob) knob.style.transform = '';
      el.style.transform = ''; el.classList.remove('active');
    };
    for (const t of zone ? [el, zone] : [el]) {
      t.addEventListener('pointerdown', (e) => start(e, t));
      t.addEventListener('pointermove', move);
      t.addEventListener('pointerup', end); t.addEventListener('pointercancel', end);
    }
  }
  /** Character-relative axes: fwd (back -1 .. forward 1) and turn (right -1 .. left 1). */
  axes(out = { fwd: 0, turn: 0 }): { fwd: number; turn: number } {
    const k = this.keys;
    out.fwd = Math.max(-1, Math.min(1, (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - this.joy.y));
    out.turn = Math.max(-1, Math.min(1, (k.has('a') || k.has('arrowleft') ? 1 : 0) - (k.has('d') || k.has('arrowright') ? 1 : 0) - this.joy.x));
    if (k.has('q')) this.h.onRotate(0.03, 0); if (k.has('e')) this.h.onRotate(-0.03, 0);
    return out;
  }
  /** Desired world-space direction (magnitude 0..1) given the camera yaw. */
  vector(yaw: number, out = { dx: 0, dz: 0 }): { dx: number; dz: number } {
    const k = this.keys;
    let f = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0) - this.joy.y;
    let r = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0) + this.joy.x;
    const m = Math.hypot(f, r); if (m > 1) { f /= m; r /= m; }
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    out.dx = sy * f - cy * r; out.dz = cy * f + sy * r;
    if (k.has('q')) this.h.onRotate(0.03, 0); if (k.has('e')) this.h.onRotate(-0.03, 0);
    return out;
  }
}
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');


