import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { AvatarConfig, MAX_HP, VehicleKind, WeaponKind, heightScale } from '@vc/shared';

type V3 = [number, number, number];
interface Spec { g: THREE.BufferGeometry; c: string; p?: V3; s?: V3; r?: V3 }

const BOX = new THREE.BoxGeometry(1, 1, 1);
const SPH = new THREE.SphereGeometry(1, 8, 6);
const HEM = new THREE.SphereGeometry(1, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 8);
const SKIRT = new THREE.CylinderGeometry(0.22, 0.32, 0.36, 8);
export const MAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Merge shapes into one geometry with per-vertex colors, so a whole body part costs one draw call. */
export function merged(specs: Spec[]): THREE.BufferGeometry {
  const parts = specs.map((sp) => {
    const g = sp.g.clone();
    _e.set(...(sp.r ?? [0, 0, 0]));
    _q.setFromEuler(_e);
    _p.set(...(sp.p ?? [0, 0, 0]));
    _s.set(...(sp.s ?? [1, 1, 1]));
    g.applyMatrix4(_m.compose(_p, _q, _s));
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(sp.c);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  });
  const out = mergeGeometries(parts, false);
  parts.forEach((p) => p.dispose());
  if (!out) throw new Error('merge failed');
  return out;
}

const EYE = '#3d4852';
export interface AvatarRig { root: THREE.Group; legL: THREE.Group; legR: THREE.Group; armL: THREE.Group; armR: THREE.Group; scale: number }

export function buildAvatar(cfg: AvatarConfig): AvatarRig {
  const sh = cfg.gender === 'male' ? 0.52 : cfg.gender === 'female' ? 0.42 : 0.47;
  const lx = cfg.gender === 'female' ? 0.12 : 0.115;
  const body: Spec[] = [
    { g: BOX, c: cfg.top, p: [0, 1.125, 0], s: [sh, 0.65, 0.26] },
    { g: SPH, c: cfg.skin, p: [0, 1.63, 0], s: [0.18, 0.19, 0.18] },
    { g: BOX, c: EYE, p: [-0.065, 1.65, 0.172], s: [0.035, 0.045, 0.02] },
    { g: BOX, c: EYE, p: [0.065, 1.65, 0.172], s: [0.035, 0.045, 0.02] },
  ];
  if (cfg.bottomStyle === 'skirt') body.push({ g: SKIRT, c: cfg.bottom, p: [0, 0.68, 0] });
  else body.push({ g: BOX, c: cfg.bottom, p: [0, 0.83, 0], s: [sh * 0.9, 0.1, 0.27] });
  if (cfg.topStyle === 'hoodie') body.push({ g: BOX, c: cfg.top, p: [0, 1.47, -0.17], s: [sh * 0.7, 0.2, 0.14] });
  const cap: Spec = { g: HEM, c: cfg.hair, p: [0, 1.655, -0.015], s: [0.2, 0.2, 0.2] };
  switch (cfg.hairStyle) {
    case 'short': body.push(cap); break;
    case 'long': body.push(cap, { g: BOX, c: cfg.hair, p: [0, 1.5, -0.14], s: [0.37, 0.42, 0.1] }); break;
    case 'bun': body.push(cap, { g: SPH, c: cfg.hair, p: [0, 1.88, -0.04], s: [0.09, 0.09, 0.09] }); break;
    case 'curly':
      body.push(cap);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2; body.push({ g: SPH, c: cfg.hair, p: [Math.cos(a) * 0.17, 1.72, Math.sin(a) * 0.17 - 0.02], s: [0.085, 0.085, 0.085] }); }
      break;
    default: break;
  }
  const root = new THREE.Group();
  root.add(new THREE.Mesh(merged(body), MAT));

  const legSpecs = (): Spec[] => {
    const upper = cfg.bottomStyle === 'pants' || cfg.bottomStyle === 'shorts' ? cfg.bottom : cfg.skin;
    const lower = cfg.bottomStyle === 'pants' ? cfg.bottom : cfg.skin;
    return [
      { g: BOX, c: upper, p: [0, -0.2, 0], s: [0.17, 0.4, 0.17] },
      { g: BOX, c: lower, p: [0, -0.6, 0], s: [0.16, 0.4, 0.16] },
      { g: BOX, c: cfg.shoes, p: [0, -0.75, 0.04], s: [0.19, 0.1, 0.29] },
    ];
  };
  const legGeo = merged(legSpecs());
  const mkLeg = (x: number) => { const g = new THREE.Group(); g.position.set(x, 0.8, 0); g.add(new THREE.Mesh(legGeo, MAT)); root.add(g); return g; };
  const legL = mkLeg(-lx), legR = mkLeg(lx);

  const long = cfg.topStyle === 'longsleeve' || cfg.topStyle === 'hoodie';
  const armSpecs = (): Spec[] => [
    { g: BOX, c: cfg.topStyle === 'tank' ? cfg.skin : cfg.top, p: [0, -0.16, 0], s: [0.13, 0.32, 0.13] },
    { g: BOX, c: long ? cfg.top : cfg.skin, p: [0, -0.46, 0], s: [0.115, 0.28, 0.115] },
    { g: BOX, c: cfg.skin, p: [0, -0.65, 0], s: [0.1, 0.1, 0.1] },
  ];
  const armGeo = merged(armSpecs());
  const mkArm = (x: number, tilt: number) => { const g = new THREE.Group(); g.position.set(x, 1.42, 0); g.rotation.z = tilt; g.add(new THREE.Mesh(armGeo, MAT)); root.add(g); return g; };
  const armL = mkArm(-(sh / 2 + 0.075), 0.06), armR = mkArm(sh / 2 + 0.075, -0.06);

  const scale = heightScale(cfg.age);
  root.scale.setScalar(scale);
  return { root, legL, legR, armL, armR, scale };
}

export type Pose = 'stand' | 'sit' | 'skate';
export function animateAvatar(r: AvatarRig, pose: Pose, speed: number, time: number): void {
  if (pose === 'sit') {
    r.legL.rotation.x = r.legR.rotation.x = -1.15;
    r.armL.rotation.x = r.armR.rotation.x = -0.85;
    return;
  }
  if (pose === 'skate') {
    // glide: legs stay together with slightly bent knees, and push out to the side one at a time in long, slow strokes
    const k = Math.min(1, speed / 3);
    const stroke = Math.sin(time * 2.6);
    r.legL.rotation.x = r.legR.rotation.x = -0.12 * k;
    r.legL.rotation.z = -Math.max(0, stroke) * 0.3 * k;
    r.legR.rotation.z = Math.max(0, -stroke) * 0.3 * k;
    r.armL.rotation.x = -stroke * 0.22 * k; r.armR.rotation.x = stroke * 0.22 * k;
    return;
  }
  const amp = Math.min(1, speed / 4) * 0.85;
  const sw = Math.sin(time * (4 + speed * 0.9)) * amp;
  r.legL.rotation.x = sw; r.legR.rotation.x = -sw;
  r.armL.rotation.x = -sw * 0.8; r.armR.rotation.x = sw * 0.8;
}

// ---------- vehicles ----------
export interface VehicleRig { group: THREE.Group; wheels: { mesh: THREE.Object3D; r: number }[]; hipY: number | null; baseY: number; pose: Pose }
const WHEEL_COL = '#4a4f55';

function wheel(r: number, w: number, x: number, y: number, z: number, torus = false): { mesh: THREE.Object3D; r: number } {
  const width = w || 0.1;
  const hub: Spec = { g: CYL, c: '#d6cfbf', s: [r * 0.5, width * 1.2, r * 0.5], r: [0, 0, Math.PI / 2] };
  const geo = torus
    ? merged([{ g: new THREE.TorusGeometry(r - 0.03, 0.04, 5, 14), c: WHEEL_COL, r: [0, Math.PI / 2, 0] }, hub,
        { g: BOX, c: '#9aa3a8', s: [0.02, r * 1.8, 0.02] }, { g: BOX, c: '#9aa3a8', s: [0.02, 0.02, r * 1.8] }])
    : merged([{ g: CYL, c: WHEEL_COL, s: [r, width, r], r: [0, 0, Math.PI / 2] }, hub]);
  const m = new THREE.Mesh(geo, MAT);
  m.position.set(x, y, z);
  return { mesh: m, r };
}
export function buildVehicle(kind: VehicleKind): VehicleRig {
  const group = new THREE.Group();
  const wheels: VehicleRig['wheels'] = [];
  let hipY: number | null = null, baseY = 0, pose: Pose = 'stand';
  const add = (specs: Spec[]) => group.add(new THREE.Mesh(merged(specs), MAT));
  switch (kind) {
    case 'skates': {
      const board = (x: number): Spec[] => [
        { g: BOX, c: '#7c93a8', p: [x, 0.1, 0.03], s: [0.2, 0.05, 0.4] },
        ...[-0.14, 0.16].map((z): Spec => ({ g: CYL, c: WHEEL_COL, p: [x, 0.05, z], s: [0.05, 0.16, 0.05], r: [0, 0, Math.PI / 2] })),
      ];
      add([...board(-0.12), ...board(0.12)]);
      baseY = 0.12; pose = 'skate'; break;
    }
    case 'cycle': {
      add([
        { g: BOX, c: '#7c93a8', p: [0, 0.62, 0], s: [0.05, 0.05, 1.0] },
        { g: BOX, c: '#7c93a8', p: [0, 0.5, -0.2], s: [0.05, 0.5, 0.05], r: [0.35, 0, 0] },
        { g: BOX, c: '#7c93a8', p: [0, 0.62, 0.55], s: [0.05, 0.6, 0.05], r: [-0.3, 0, 0] },
        { g: BOX, c: '#4a4f55', p: [0, 0.95, 0.62], s: [0.5, 0.05, 0.05] },
        { g: BOX, c: '#4a4f55', p: [0, 0.77, -0.3], s: [0.13, 0.05, 0.22] },
      ]);
      wheels.push(wheel(0.34, 0, 0, 0.34, 0.6, true), wheel(0.34, 0, 0, 0.34, -0.6, true));
      hipY = 0.8; pose = 'sit'; break;
    }
    case 'bike': {
      add([
        { g: BOX, c: '#6f7f8f', p: [0, 0.6, 0], s: [0.24, 0.26, 1.2] },
        { g: BOX, c: '#8aa28f', p: [0, 0.88, 0.2], s: [0.32, 0.26, 0.55] },
        { g: BOX, c: '#3d4852', p: [0, 0.82, -0.4], s: [0.26, 0.1, 0.6] },
        { g: BOX, c: '#6f7f8f', p: [0, 0.75, 0.78], s: [0.07, 0.8, 0.07], r: [-0.35, 0, 0] },
        { g: BOX, c: '#3d4852', p: [0, 1.12, 0.62], s: [0.7, 0.06, 0.06] },
        { g: BOX, c: '#d6c9a8', p: [0, 0.95, 0.9], s: [0.18, 0.14, 0.06] },
      ]);
      wheels.push(wheel(0.4, 0.12, 0, 0.4, 0.85), wheel(0.4, 0.12, 0, 0.4, -0.85));
      hipY = 0.95; pose = 'sit'; break;
    }
    case 'car': {
      add([
        { g: BOX, c: '#9aa6b8', p: [0, 0.5, 0], s: [1.7, 0.5, 3.4] },
        { g: BOX, c: '#8793a6', p: [0, 0.82, 1.2], s: [1.6, 0.18, 1.0] },
        { g: BOX, c: '#cdd9dd', p: [0, 1.0, 0.4], s: [1.5, 0.4, 0.07], r: [-0.5, 0, 0] },
        { g: BOX, c: '#8793a6', p: [0, 0.85, -1.1], s: [1.5, 0.2, 1.0] },
        { g: BOX, c: '#f1ead7', p: [-0.6, 0.55, 1.71], s: [0.3, 0.14, 0.05] },
        { g: BOX, c: '#f1ead7', p: [0.6, 0.55, 1.71], s: [0.3, 0.14, 0.05] },
        { g: BOX, c: '#b59a8f', p: [-0.6, 0.55, -1.71], s: [0.3, 0.12, 0.05] },
        { g: BOX, c: '#b59a8f', p: [0.6, 0.55, -1.71], s: [0.3, 0.12, 0.05] },
      ]);
      for (const x of [-0.88, 0.88]) for (const z of [-1.1, 1.1]) wheels.push(wheel(0.34, 0.24, x, 0.34, z));
      hipY = 0.62; pose = 'sit'; break;
    }
    default: break;
  }
  for (const w of wheels) group.add(w.mesh);
  return { group, wheels, hipY, baseY, pose };
}

// ---------- name label ----------
const labelCache = new Map<string, THREE.CanvasTexture>();
export function nameLabel(name: string): THREE.Sprite {
  let tex = labelCache.get(name);
  if (!tex) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 56;
    const x = c.getContext('2d')!;
    x.fillStyle = 'rgba(247,243,234,0.88)';
    x.beginPath(); x.roundRect(4, 6, 248, 44, 14); x.fill();
    x.fillStyle = '#3d4852'; x.font = '600 26px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(name, 128, 29, 232);
    tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    if (labelCache.size > 200) { for (const [k, t] of labelCache) { t.dispose(); labelCache.delete(k); break; } }
    labelCache.set(name, tex);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(2.1, 0.46, 1);
  return s;
}

// ---------- weapons ----------
const weaponGeo = new Map<WeaponKind, THREE.BufferGeometry | null>();
/** Small low-poly gun held in the right hand, pointing forward (+z). null for fists. */
export function weaponGeometry(w: WeaponKind): THREE.BufferGeometry | null {
  if (weaponGeo.has(w)) return weaponGeo.get(w)!;
  const dark = '#4a4f55', wood = '#8a735f', metal = '#9aa3a8';
  let g: THREE.BufferGeometry | null = null;
  switch (w) {
    case 'pistol': g = merged([{ g: BOX, c: dark, p: [0, 0, 0.12], s: [0.07, 0.09, 0.26] }, { g: BOX, c: dark, p: [0, -0.08, 0.02], s: [0.06, 0.14, 0.07] }]); break;
    case 'smg': g = merged([{ g: BOX, c: dark, p: [0, 0, 0.18], s: [0.08, 0.1, 0.4] }, { g: BOX, c: dark, p: [0, -0.1, 0.1], s: [0.05, 0.16, 0.06] }, { g: BOX, c: metal, p: [0, 0.02, 0.42], s: [0.04, 0.04, 0.12] }]); break;
    case 'shotgun': g = merged([{ g: BOX, c: wood, p: [0, -0.02, -0.02], s: [0.08, 0.1, 0.3] }, { g: BOX, c: dark, p: [0, 0.02, 0.32], s: [0.07, 0.07, 0.55] }]); break;
    case 'sniper': g = merged([{ g: BOX, c: wood, p: [0, -0.02, 0.0], s: [0.07, 0.1, 0.34] }, { g: BOX, c: dark, p: [0, 0.01, 0.48], s: [0.05, 0.05, 0.75] }, { g: BOX, c: dark, p: [0, 0.1, 0.18], s: [0.05, 0.06, 0.24] }]); break;
    case 'water': g = merged([{ g: BOX, c: '#7c93a8', p: [0, 0, 0.12], s: [0.1, 0.12, 0.3] }, { g: BOX, c: '#d4bf7a', p: [0, 0.12, 0.08], s: [0.12, 0.12, 0.14] }, { g: BOX, c: '#c79a8f', p: [0, -0.09, 0.0], s: [0.06, 0.14, 0.07] }]); break;
    default: g = null;
  }
  weaponGeo.set(w, g);
  return g;
}

// ---------- health bar ----------
function drawHealth(canvas: HTMLCanvasElement, hp: number) {
  const x = canvas.getContext('2d')!;
  x.clearRect(0, 0, canvas.width, canvas.height);
  x.fillStyle = 'rgba(61,72,82,0.75)'; x.beginPath(); x.roundRect(0, 0, canvas.width, canvas.height, 6); x.fill();
  const k = Math.max(0, Math.min(1, hp / MAX_HP));
  x.fillStyle = k > 0.5 ? '#8aa28f' : k > 0.25 ? '#d4bf7a' : '#c79a8f';
  x.beginPath(); x.roundRect(3, 3, (canvas.width - 6) * k, canvas.height - 6, 4); x.fill();
}

/** A player: avatar + optional vehicle + name label + weapon + health bar. Position it with root.position / root.rotation.y. */
export class PlayerModel {
  readonly root = new THREE.Group();
  private holder = new THREE.Group();
  private rig!: AvatarRig;
  private veh!: VehicleRig;
  private label!: THREE.Sprite;
  private kind: VehicleKind = 'walk';
  private cfg: AvatarConfig;
  private t = Math.random() * 10;
  private weapon: WeaponKind = 'fists';
  private gun: THREE.Mesh | null = null;
  private hpCanvas = document.createElement('canvas');
  private hpTex: THREE.CanvasTexture;
  private hpBar: THREE.Sprite;
  private hp = MAX_HP;
  private down = false;
  private ghostUntil = 0;
  constructor(cfg: AvatarConfig, kind: VehicleKind = 'walk') {
    this.cfg = cfg;
    this.hpCanvas.width = 128; this.hpCanvas.height = 16;
    drawHealth(this.hpCanvas, MAX_HP);
    this.hpTex = new THREE.CanvasTexture(this.hpCanvas); this.hpTex.colorSpace = THREE.SRGBColorSpace;
    this.hpBar = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.hpTex, transparent: true, depthWrite: false }));
    this.hpBar.scale.set(1.3, 0.16, 1); this.hpBar.visible = false;
    this.root.add(this.holder);
    this.rebuild(kind);
  }
  private free() {
    this.holder.traverse((o) => { if (o instanceof THREE.Mesh && o !== this.gun) o.geometry.dispose(); });
    if (this.label) (this.label.material as THREE.SpriteMaterial).dispose();
  }
  private rebuild(kind: VehicleKind) {
    this.free();
    this.holder.clear();
    this.kind = kind;
    this.rig = buildAvatar(this.cfg);
    this.veh = buildVehicle(kind);
    this.holder.add(this.veh.group, this.rig.root);
    const y = this.veh.hipY !== null ? this.veh.hipY - 0.8 * this.rig.scale : this.veh.baseY;
    this.rig.root.position.set(0, y, this.veh.hipY !== null ? -0.05 : 0);
    this.label = nameLabel(this.cfg.name);
    this.label.position.y = y + 1.95 * this.rig.scale + 0.35;
    this.hpBar.position.y = this.label.position.y + 0.38;
    this.holder.add(this.label, this.hpBar);
    this.gun = null;
    this.attachWeapon();
  }
  private attachWeapon() {
    if (this.gun) { this.gun.removeFromParent(); this.gun = null; }
    const g = weaponGeometry(this.weapon);
    if (!g) return;
    this.gun = new THREE.Mesh(g, MAT);
    this.gun.position.set(0, -0.62, 0.06);          // in the right hand
    this.gun.rotation.x = Math.PI / 2;               // point along the arm, which is raised to point forward
    this.rig.armR.add(this.gun);
  }
  setAvatar(cfg: AvatarConfig) { this.cfg = cfg; this.rebuild(this.kind); }
  setVehicle(kind: VehicleKind) { if (kind !== this.kind) this.rebuild(kind); }
  setWeapon(w: WeaponKind) { if (w !== this.weapon) { this.weapon = w; this.attachWeapon(); } }
  setHealth(hp: number) {
    const v = Math.round(hp);
    if (v === this.hp) return;
    this.hp = v; drawHealth(this.hpCanvas, v); this.hpTex.needsUpdate = true;
    this.hpBar.visible = v < MAX_HP && !this.down;
  }
  /** Knocked out: lie flat on the ground. */
  setDown(down: boolean) {
    this.down = down;
    this.holder.rotation.x = down ? -Math.PI / 2 : 0;
    this.holder.position.y = down ? 0.25 : 0;
    this.hpBar.visible = !down && this.hp < MAX_HP;
  }
  /** Blink for a while (spawn protection). */
  ghost(ms: number) { this.ghostUntil = performance.now() + ms; }
  get vehicle() { return this.kind; }
  get weaponKind() { return this.weapon; }
  get isDown() { return this.down; }
  animate(speed: number, dt: number) {
    this.t += dt;
    const now = performance.now();
    this.holder.visible = now >= this.ghostUntil || Math.floor(now / 120) % 2 === 0;
    if (this.down) return;
    animateAvatar(this.rig, this.veh.pose, speed, this.t);
    if (this.gun) { this.rig.armR.rotation.x = -1.45; this.rig.armR.rotation.z = 0; }   // hold the weapon pointed forward
    for (const w of this.veh.wheels) w.mesh.rotation.x += (speed * dt) / w.r;
  }
  dispose() { this.free(); this.holder.clear(); this.hpTex.dispose(); (this.hpBar.material as THREE.SpriteMaterial).dispose(); }
}


