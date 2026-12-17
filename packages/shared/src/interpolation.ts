import { wrapPi } from './movement';

export interface Pose { x: number; z: number; ry: number; s: number }
interface Sample extends Pose { t: number }

/** Buffers timestamped poses and returns a smooth pose slightly in the past. */
export class Interpolator {
  private buf: Sample[] = [];
  constructor(private delayMs = 100) {}
  push(t: number, p: Pose): void {
    this.buf.push({ t, x: p.x, z: p.z, ry: p.ry, s: p.s });
    if (this.buf.length > 30) this.buf.shift();
  }
  sample(now: number, out: Pose = { x: 0, z: 0, ry: 0, s: 0 }): Pose | null {
    const b = this.buf;
    if (!b.length) return null;
    const rt = now - this.delayMs;
    if (rt <= b[0].t) return Object.assign(out, b[0]);
    const last = b[b.length - 1];
    if (rt >= last.t) return Object.assign(out, last);
    for (let i = b.length - 1; i > 0; i--) {
      const a = b[i - 1], c = b[i];
      if (a.t <= rt && rt <= c.t) {
        const k = c.t === a.t ? 1 : (rt - a.t) / (c.t - a.t);
        out.x = a.x + (c.x - a.x) * k;
        out.z = a.z + (c.z - a.z) * k;
        out.ry = wrapPi(a.ry + wrapPi(c.ry - a.ry) * k);
        out.s = a.s + (c.s - a.s) * k;
        return out;
      }
    }
    return Object.assign(out, last);
  }
}
