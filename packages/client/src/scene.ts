import * as THREE from 'three';
import { SAFE_ZONE, wrapPi, BLOCK_CENTERS, CITY, FOUNTAIN, ROAD_CENTERS, generateBuildings, generateTrees } from '@vc/shared';

export const COLORS = {
  sky: '#dde5e6', ground: '#a9c19e', road: '#d2cdc2', pad: '#e6dfcf', plaza: '#f0eadb',
  buildings: ['#d9cdb8', '#c4ccd0', '#cdd6c3', '#d8c3b8', '#bfc9d6', '#e0d8c4'], roof: '#a9a99f',
  leaves: ['#86a082', '#93ab88', '#76927a'], trunk: '#8a735f', water: '#a9c4cf',
};

export interface World {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; roofs: THREE.InstancedMesh;
  resize: () => void; render: () => void;
}

const flat = (hex: string) => new THREE.MeshLambertMaterial({ color: hex, flatShading: true });

export function createWorld(canvas: HTMLCanvasElement): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(COLORS.sky);
  scene.fog = new THREE.Fog(COLORS.sky, 70, 190);
  scene.add(new THREE.HemisphereLight('#ffffff', '#c9d2c0', 1.3), new THREE.AmbientLight('#ffffff', 0.9));
  const sun = new THREE.DirectionalLight('#fff4e0', 1.3);
  sun.position.set(-40, 80, 30);
  scene.add(sun);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 260);

  const size = CITY.half * 2;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(size + 200, size + 200).rotateX(-Math.PI / 2), flat(COLORS.ground));
  ground.position.y = -0.02;
  scene.add(ground);

  // roads
  const roadMat = flat(COLORS.road);
  for (const c of ROAD_CENTERS) {
    const a = new THREE.Mesh(new THREE.PlaneGeometry(12, size).rotateX(-Math.PI / 2), roadMat); a.position.set(c, 0.01, 0);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(size, 12).rotateX(-Math.PI / 2), roadMat); b.position.set(0, 0.01, c);
    scene.add(a, b);
  }
  // outer ring road edges so the border reads as a road
  const m = new THREE.Matrix4();

  // block pads
  const pads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), flat(COLORS.pad), BLOCK_CENTERS.length ** 2);
  let i = 0;
  for (const bx of BLOCK_CENTERS) for (const bz of BLOCK_CENTERS) {
    const plaza = bx === 0 && bz === 0;
    m.compose(new THREE.Vector3(bx, 0.05, bz), new THREE.Quaternion(), new THREE.Vector3(30, 0.1, 30));
    pads.setMatrixAt(i, m);
    pads.setColorAt(i, new THREE.Color(plaza ? COLORS.plaza : COLORS.pad));
    i++;
  }
  scene.add(pads);

  // buildings (one instanced mesh for walls, one for roofs)
  const b = generateBuildings();
  const walls = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), flat('#ffffff'), b.length);
  const roofs = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), flat(COLORS.roof), b.length);
  const col = new THREE.Color();
  b.forEach((o, k) => {
    m.compose(new THREE.Vector3(o.x, 0.1, o.z), new THREE.Quaternion(), new THREE.Vector3(o.w, o.h, o.d));
    walls.setMatrixAt(k, m); walls.setColorAt(k, col.set(COLORS.buildings[o.c % COLORS.buildings.length]));
    m.compose(new THREE.Vector3(o.x, o.h + 0.1, o.z), new THREE.Quaternion(), new THREE.Vector3(o.w + 0.5, 0.35, o.d + 0.5));
    roofs.setMatrixAt(k, m);
  });
  scene.add(walls, roofs);

  // trees
  const t = generateTrees();
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 1, 5).translate(0, 0.5, 0), flat(COLORS.trunk), t.length);
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(0.9, 2.2, 6).translate(0, 1.1, 0), flat('#ffffff'), t.length);
  t.forEach((o, k) => {
    m.compose(new THREE.Vector3(o.x, 0.1, o.z), new THREE.Quaternion(), new THREE.Vector3(o.s, o.s * 1.6, o.s));
    trunks.setMatrixAt(k, m);
    m.compose(new THREE.Vector3(o.x, 0.1 + o.s * 1.4, o.z), new THREE.Quaternion(), new THREE.Vector3(o.s, o.s, o.s));
    crowns.setMatrixAt(k, m); crowns.setColorAt(k, col.set(COLORS.leaves[k % COLORS.leaves.length]));
  });
  scene.add(trunks, crowns);

  // fountain in the plaza
  const fh = FOUNTAIN.h;
  const basin = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.8, fh, 10), flat('#cfc8b8')); basin.position.y = fh / 2 + 0.1;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.1, 10), flat(COLORS.water)); water.position.y = fh + 0.12;
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 2.2, 6), flat('#cfc8b8')); pillar.position.y = 1.7;
  scene.add(basin, water, pillar);

  // fence around the edge of the city (you cannot leave the map; now you can see where it ends)
  const edge = CITY.half - 0.4, gap = 4, perSide = Math.floor((edge * 2) / gap) + 1;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 1.4, 0.25).translate(0, 0.7, 0), flat('#a8957c'), perSide * 4);
  let pi = 0;
  for (let k = 0; k < perSide; k++) {
    const a = -edge + k * gap;
    for (const [x, z] of [[a, -edge], [a, edge], [-edge, a], [edge, a]] as [number, number][]) { m.compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); posts.setMatrixAt(pi++, m); }
  }
  scene.add(posts);
  const railMat = flat('#c2ad8f');
  for (const y of [0.55, 1.1]) for (const [x, z, w, d] of [[0, -edge, edge * 2, 0.12], [0, edge, edge * 2, 0.12], [-edge, 0, 0.12, edge * 2], [edge, 0, 0.12, edge * 2]]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), railMat); rail.position.set(x, y, z); scene.add(rail);
  }

  // safe zone: a soft ring around the plaza fountain
  const ring = new THREE.Mesh(new THREE.RingGeometry(SAFE_ZONE.r - 0.35, SAFE_ZONE.r, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8aa28f', transparent: true, opacity: 0.7, depthWrite: false }));
  ring.position.set(SAFE_ZONE.x, 0.13, SAFE_ZONE.z); scene.add(ring);

  const resize = () => {
    const w = canvas.clientWidth || window.innerWidth, h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera, roofs, resize, render: () => renderer.render(scene, camera) };
}

/** Third-person chase camera. yaw is the direction the camera looks (forward = (sin yaw, cos yaw)). */
export class ChaseCamera {
  yaw = 0; pitch = 0.62; dist = 11;
  private tx = 0; private tz = 0; private ready = false;
  update(cam: THREE.PerspectiveCamera, x: number, z: number, dt: number, lift = 1.5) {
    if (!this.ready) { this.tx = x; this.tz = z; this.ready = true; }
    const k = 1 - Math.exp(-dt * 10);
    this.tx += (x - this.tx) * k; this.tz += (z - this.tz) * k;
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    cam.position.set(this.tx - Math.sin(this.yaw) * cp * this.dist, lift + sp * this.dist, this.tz - Math.cos(this.yaw) * cp * this.dist);
    cam.lookAt(this.tx, lift, this.tz);
  }
  /** Until this time (ms) the player is looking around by hand, so the camera does not swing back behind the character. */
  manualUntil = 0;
  /** Ease the view back behind the character (used with character-relative controls). */
  follow(ry: number, dt: number, nowMs: number) {
    if (nowMs < this.manualUntil) return;
    this.yaw += wrapPi(ry - this.yaw) * (1 - Math.exp(-dt * 2.2));
  }
  rotate(dyaw: number, dpitch: number) {
    this.manualUntil = performance.now() + 2500;
    this.yaw += dyaw;
    this.pitch = Math.max(0.15, Math.min(1.3, this.pitch + dpitch));
  }
  zoom(d: number) { this.dist = Math.max(5, Math.min(24, this.dist + d)); }
}





