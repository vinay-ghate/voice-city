import { VehicleDef } from './vehicles';
import { Box, COLLIDERS, resolveCollisions } from './world';

export interface MoveState { x: number; z: number; ry: number; speed: number }
export interface MoveInput { dx: number; dz: number }

export function wrapPi(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/** Heading turns toward the desired direction at a limited rate; speed ramps with acceleration. Forward is (sin ry, cos ry). */
export function stepMovement(s: MoveState, input: MoveInput, v: VehicleDef, dt: number, boxes: Box[] = COLLIDERS): MoveState {
  const mag = Math.min(1, Math.hypot(input.dx, input.dz));
  let ry = s.ry;
  let target = 0;
  if (mag > 0.05) {
    const diff = wrapPi(Math.atan2(input.dx, input.dz) - ry);
    const turn = Math.max(-v.turnRate * dt, Math.min(v.turnRate * dt, diff));
    ry = wrapPi(ry + turn);
    const remaining = wrapPi(Math.atan2(input.dx, input.dz) - ry);
    const aligned = Math.max(0, Math.cos(remaining));
    target = v.maxSpeed * mag * (v.turnRate >= 10 ? 1 : 0.4 + 0.6 * aligned);
  }
  const rate = target > s.speed ? v.accel : v.accel * 0.7;
  let speed = s.speed + Math.max(-rate * dt, Math.min(rate * dt, target - s.speed));
  const nx = s.x + Math.sin(ry) * speed * dt;
  const nz = s.z + Math.cos(ry) * speed * dt;
  const r = resolveCollisions(nx, nz, v.radius, boxes);
  if (r.hit) speed *= 0.6;
  return { x: r.x, z: r.z, ry, speed };
}
