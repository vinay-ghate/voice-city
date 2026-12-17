export const VOICE_RADIUS = 20;
export function dist2d(ax: number, az: number, bx: number, bz: number): number {
  return Math.hypot(ax - bx, az - bz);
}
/** Voice gain 0..1: full volume close up, linear fade to 0 at VOICE_RADIUS. */
export function voiceGain(distance: number, radius = VOICE_RADIUS): number {
  if (distance >= radius) return 0;
  if (distance <= 2) return 1;
  return 1 - (distance - 2) / (radius - 2);
}
