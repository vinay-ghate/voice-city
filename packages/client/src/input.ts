import { VEHICLE_KINDS, VehicleKind } from '@vc/shared';

export interface InputHandlers { onVehicle: (k: VehicleKind) => void; onMic: () => void; onRotate: (dyaw: number, dpitch: number) => void; onZoom: (d: number) => void; onHorn?: () => void }

/** Keyboard, mouse-drag camera, wheel zoom, and a touch joystick. */
export class Input {
  private keys = new Set<string>();
  private joy = { x: 0, y: 0 };
  constructor(private canvas: HTMLElement, private h: InputHandlers, joystick: HTMLElement | null) {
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
    if (joystick) this.bindJoystick(joystick);
  }
  private bindJoystick(el: HTMLElement) {
    const knob = el.querySelector<HTMLElement>('.knob');
    let id = -1;
    const set = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      let x = (e.clientX - (r.left + r.width / 2)) / (r.width / 2), y = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      this.joy.x = x; this.joy.y = y;
      if (knob) knob.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
    };
    el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); set(e); });
    el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    const end = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; this.joy.x = this.joy.y = 0; if (knob) knob.style.transform = ''; };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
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


