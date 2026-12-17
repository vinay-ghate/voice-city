import * as THREE from 'three';
import { AvatarConfig, Interpolator, PlayerInfo, Pose, SnapRow, VehicleKind } from '@vc/shared';
import { PlayerModel } from './models';

export interface Remote {
  id: string; avatar: AvatarConfig; model: PlayerModel; interp: Interpolator; pose: Pose; v: VehicleKind;
}

/** Other players in the city: models, smoothing, and lookups. */
export class Remotes {
  readonly map = new Map<string, Remote>();
  constructor(private scene: THREE.Scene) {}

  add(info: PlayerInfo, now: number) {
    this.remove(info.id);
    const s = info.state;
    const r: Remote = { id: info.id, avatar: info.avatar, model: new PlayerModel(info.avatar, s.v), interp: new Interpolator(110), pose: { x: s.x, z: s.z, ry: s.ry, s: s.s }, v: s.v };
    r.interp.push(now, r.pose);
    r.model.root.position.set(s.x, 0, s.z);
    this.scene.add(r.model.root);
    this.map.set(info.id, r);
  }
  remove(id: string) {
    const r = this.map.get(id); if (!r) return;
    this.scene.remove(r.model.root); r.model.dispose(); this.map.delete(id);
  }
  clear() { for (const id of [...this.map.keys()]) this.remove(id); }
  setAvatar(id: string, a: AvatarConfig) { const r = this.map.get(id); if (r) { r.avatar = a; r.model.setAvatar(a); } }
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
