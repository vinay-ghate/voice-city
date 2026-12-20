import * as THREE from 'three';
import { AvatarConfig, CombatInfo, Interpolator, PlayerInfo, Pose, SPAWN_PROTECT_MS, SnapRow, VehicleKind, WeaponKind } from '@vc/shared';
import { PlayerModel } from './models';

export interface Remote {
  id: string; avatar: AvatarConfig; model: PlayerModel; interp: Interpolator; pose: Pose; v: VehicleKind; c: CombatInfo;
  /** a practice bot (no voice, no mute) */
  bot: boolean;
}

/** Other players in the city: models, smoothing, and lookups. */
export class Remotes {
  readonly map = new Map<string, Remote>();
  constructor(private scene: THREE.Scene) {}

  add(info: PlayerInfo, now: number) {
    this.remove(info.id);
    const s = info.state;
    const r: Remote = {
      id: info.id, avatar: info.avatar, model: new PlayerModel(info.avatar, s.v), interp: new Interpolator(110),
      pose: { x: s.x, z: s.z, ry: s.ry, s: s.s }, v: s.v, c: { ...info.c }, bot: !!info.bot,
    };
    r.interp.push(now, r.pose);
    r.model.root.position.set(s.x, 0, s.z);
    r.model.setWeapon(r.c.w); r.model.setHealth(r.c.hp); r.model.setDown(!r.c.alive);
    this.scene.add(r.model.root);
    this.map.set(info.id, r);
  }
  remove(id: string) {
    const r = this.map.get(id); if (!r) return;
    this.scene.remove(r.model.root); r.model.dispose(); this.map.delete(id);
  }
  clear() { for (const id of [...this.map.keys()]) this.remove(id); }
  setAvatar(id: string, a: AvatarConfig) { const r = this.map.get(id); if (r) { r.avatar = a; r.model.setAvatar(a); } }
  setWeapon(id: string, w: WeaponKind) { const r = this.map.get(id); if (r) { r.c.w = w; r.model.setWeapon(w); } }
  setHealth(id: string, hp: number) { const r = this.map.get(id); if (r) { r.c.hp = hp; r.model.setHealth(hp); } }
  knockOut(id: string) { const r = this.map.get(id); if (r) { r.c.alive = false; r.c.hp = 0; r.c.deaths += 1; r.c.streak = 0; r.model.setDown(true); } }
  /** Jump straight to the respawn point (no sliding across the map) and blink while protected. */
  respawn(id: string, x: number, z: number, now: number) {
    const r = this.map.get(id); if (!r) return;
    r.c.alive = true; r.c.hp = 100;
    r.interp = new Interpolator(110);
    r.pose = { x, z, ry: r.pose.ry, s: 0 };
    r.interp.push(now, r.pose);
    r.model.setDown(false); r.model.setHealth(100); r.model.ghost(SPAWN_PROTECT_MS);
  }
  snap(rows: SnapRow[], selfId: string | null, now: number) {
    for (const [id, x, z, ry, v, s] of rows) {
      const r = this.map.get(id);
      if (!r || id === selfId) continue;
      r.v = v;
      r.interp.push(now, { x, z, ry, s });
    }
  }
  update(now: number, dt: number) {
    for (const r of this.map.values()) {
      if (!r.interp.sample(now, r.pose)) continue;
      r.model.setVehicle(r.v);
      r.model.root.position.set(r.pose.x, 0, r.pose.z);
      r.model.root.rotation.y = r.pose.ry;
      r.model.animate(r.pose.s, dt);
    }
  }
}
