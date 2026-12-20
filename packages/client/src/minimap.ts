import { CITY, ROAD_CENTERS, SAFE_ZONE, VOICE_RADIUS, generateBuildings } from '@vc/shared';
import type { Remote } from './remote';

const BUILDINGS = generateBuildings();
export const MAP_RADIUS = 60; // world units shown from the centre to the edge

/** Items whose pose is within adius of (x, z). */
export function nearby<T extends { pose: { x: number; z: number } }>(items: Iterable<T>, x: number, z: number, radius: number): T[] {
  const out: T[] = [];
  for (const it of items) if (Math.hypot(it.pose.x - x, it.pose.z - z) <= radius) out.push(it);
  return out;
}

/** Round minimap, rotated so the top is where the camera looks. Shows only players within MAP_RADIUS. */
export class Minimap {
  private ctx: CanvasRenderingContext2D;
  /** How many other players were drawn last frame (used by tests). */
  drawn = 0;
  /** Next race checkpoint (world x, z), shown as a marker. */
  marker: [number, number] | null = null;
  /** dashed circle for how far your voice carries (hidden in private rooms, where everyone hears you) */
  voiceCircle = true;
  constructor(private canvas: HTMLCanvasElement) { this.ctx = canvas.getContext('2d')!; }

  draw(meX: number, meZ: number, yaw: number, ry: number, remotes: Iterable<Remote>, topColor: string) {
    const { ctx, canvas } = this;
    const w = canvas.width, c = w / 2, s = c / MAP_RADIUS;
    const sy = Math.sin(yaw), cy = Math.cos(yaw);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, w);
    ctx.save();
    ctx.beginPath(); ctx.arc(c, c, c - 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#c9d6c0'; ctx.fillRect(0, 0, w, w);
    // world to map: right = (-cos, sin), up = (sin, cos)
    const a = -cy * s, b = -sy * s, cc = sy * s, d = -cy * s;
    ctx.setTransform(a, b, cc, d, c - (a * meX + cc * meZ), c - (b * meX + d * meZ));
    ctx.fillStyle = '#e4ddcd';
    for (const r of ROAD_CENTERS) { ctx.fillRect(r - 6, -CITY.half, 12, CITY.half * 2); ctx.fillRect(-CITY.half, r - 6, CITY.half * 2, 12); }
    ctx.fillStyle = '#a9b4a3';
    for (const bd of BUILDINGS) ctx.fillRect(bd.x - bd.w / 2, bd.z - bd.d / 2, bd.w, bd.d);
    ctx.strokeStyle = '#a8957c'; ctx.lineWidth = 1 / s * 3; ctx.strokeRect(-CITY.half, -CITY.half, CITY.half * 2, CITY.half * 2);   // fence
    ctx.fillStyle = 'rgba(138,162,143,0.35)'; ctx.beginPath(); ctx.arc(SAFE_ZONE.x, SAFE_ZONE.z, SAFE_ZONE.r, 0, Math.PI * 2); ctx.fill();   // safe zone
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // voice range
    ctx.strokeStyle = 'rgba(124,147,168,0.7)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
    if (this.voiceCircle) { ctx.beginPath(); ctx.arc(c, c, VOICE_RADIUS * s, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
    const close = nearby(remotes, meX, meZ, MAP_RADIUS - 2);
    this.drawn = close.length;
    for (const r of close) {
      const dx = r.pose.x - meX, dz = r.pose.z - meZ;
      const px = c + (a * dx + cc * dz), py = c + (b * dx + d * dz);
      ctx.fillStyle = r.avatar.top; ctx.strokeStyle = '#3d4852'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (this.marker) {
      let px = c + (a * (this.marker[0] - meX) + cc * (this.marker[1] - meZ)), py = c + (b * (this.marker[0] - meX) + d * (this.marker[1] - meZ));
      const dd = Math.hypot(px - c, py - c), max = c - 14;
      if (dd > max) { px = c + ((px - c) / dd) * max; py = c + ((py - c) / dd) * max; }
      ctx.fillStyle = '#8aa28f'; ctx.strokeStyle = '#3d4852'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(px, py - 11); ctx.lineTo(px + 11, py); ctx.lineTo(px, py + 11); ctx.lineTo(px - 11, py); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
    // me: arrow pointing along my heading relative to the camera
    ctx.fillStyle = topColor; ctx.strokeStyle = '#3d4852'; ctx.lineWidth = 3;
    ctx.save(); ctx.translate(c, c); ctx.rotate(yaw - ry);
    ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 9); ctx.lineTo(0, 4); ctx.lineTo(-9, 9); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
  }
}




