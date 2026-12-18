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

export interface Body { x: number; z: number; radius: number }

/**
 * Bump into other players and their vehicles. Every client runs this for its own character, so both sides
 * move apart (each takes half of the overlap). Returns the corrected position and whether we hit something.
 */
export function collideWithPlayers(s: MoveState, radius: number, others: Iterable<Body>, boxes: Box[] = COLLIDERS): MoveState & { hit: boolean; impact: number } {
  let { x, z, speed } = s;
  let hit = false, impact = 0;
  for (const o of others) {
    let dx = x - o.x, dz = z - o.z;
    const min = radius + o.radius, d = Math.hypot(dx, dz);
    if (d >= min) continue;
    if (d < 1e-6) { dx = Math.sin(s.ry); dz = Math.cos(s.ry); } else { dx /= d; dz /= d; }
    const push = (min - d) / 2 + 0.02;
    x += dx * push; z += dz * push;
    // closing speed along the line between us decides how hard the bump is
    const closing = Math.max(0, -(Math.sin(s.ry) * dx + Math.cos(s.ry) * dz)) * Math.abs(speed);
    impact = Math.max(impact, closing);
    hit = true;
  }
  if (!hit) return { ...s, hit: false, impact: 0 };
  const r = resolveCollisions(x, z, radius, boxes);       // never get pushed into a wall
  return { x: r.x, z: r.z, ry: s.ry, speed: speed * (impact > 1 ? 0.35 : 0.85), hit: true, impact };
}

export interface DriveInput { fwd: number; turn: number }

/**
 * Character-relative controls: forward goes where the character faces, turn steers it.
 * fwd is -1..1 (back to forward), turn is -1..1 (positive = turn left).
 * Vehicles steer only while rolling, walkers can turn on the spot. Reverse is slower.
 */
export function stepDrive(s: MoveState, input: DriveInput, v: VehicleDef, dt: number, boxes: Box[] = COLLIDERS): MoveState {
  const fwd = Math.max(-1, Math.min(1, input.fwd)), turn = Math.max(-1, Math.min(1, input.turn));
  const target = fwd >= 0 ? v.maxSpeed * fwd : v.maxSpeed * 0.4 * fwd;
  const braking = (target < 0 && s.speed > 0) || (target > 0 && s.speed < 0);
  const rate = (target === 0 ? v.accel * 0.7 : braking ? v.accel * 1.5 : v.accel);
  const speed = s.speed + Math.max(-rate * dt, Math.min(rate * dt, target - s.speed));
  const rolling = v.steer >= 3 ? 1 : Math.max(0.2, Math.min(1, Math.abs(speed) / (v.maxSpeed * 0.25)));
  const ry = wrapPi(s.ry + turn * v.steer * rolling * dt);
  const r = resolveCollisions(s.x + Math.sin(ry) * speed * dt, s.z + Math.cos(ry) * speed * dt, v.radius, boxes);
  return { x: r.x, z: r.z, ry, speed: r.hit ? speed * 0.6 : speed };
}
