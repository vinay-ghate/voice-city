import { VEHICLE_KINDS, VehicleKind } from '@vc/shared';

export interface InputHandlers { onVehicle: (k: VehicleKind) => void; onMic: () => void; onRotate: (dyaw: number, dpitch: number) => void; onZoom: (d: number) => void }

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
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    let drag: { id: number; x: number; y: number } | null = null;
    canvas.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse' || !joystick) drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
    window.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      this.h.onRotate(-(e.clientX - drag.x) * 0.006, (e.clientY - drag.y) * 0.004);
      drag.x = e.clientX; drag.y = e.clientY;
    });
    window.addEventListener('pointerup', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); this.h.onZoom(Math.sign(e.deltaY) * 1.2); }, { passive: false });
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
