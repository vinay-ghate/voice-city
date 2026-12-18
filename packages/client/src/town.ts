import * as THREE from 'three';
import { buildingName, facade, generateBuildings, Panel } from '@vc/shared';

const SIGN_POOL = 14;
const SIGN_RANGE = 55;

function signTexture(name: string): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f3ecda'; x.beginPath(); x.roundRect(4, 4, 504, 88, 16); x.fill();
  x.strokeStyle = '#8aa28f'; x.lineWidth = 6; x.stroke();
  x.fillStyle = '#3d4852'; x.font = '700 40px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(name, 256, 50, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Windows, doors (instanced) and shop signs (a small pool reused for the nearest buildings). */
export function addTownDetail(scene: THREE.Scene) {
  const buildings = generateBuildings();
  const facades = buildings.map((b, i) => facade(b, i));
  const winCount = facades.reduce((n, f) => n + f.windows.length, 0);
  const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), winCount);
  const doors = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true, color: '#8b6f5a' }), facades.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const put = (mesh: THREE.InstancedMesh, k: number, a: Panel, depth: number) => {
    q.setFromAxisAngle(up, a.rotY); p.set(a.x, a.y, a.z); s.set(a.w, a.h, depth);
    mesh.setMatrixAt(k, m.compose(p, q, s));
  };
  let wi = 0;
  facades.forEach((f, i) => {
    for (const w of f.windows) { put(windows, wi, w, 0.1); windows.setColorAt(wi, col.set(w.lit ? '#efe1b0' : '#b7cbd6')); wi++; }
    put(doors, i, f.door, 0.22);
  });
  scene.add(windows, doors);

  // sign pool
  const textures = new Map<string, THREE.CanvasTexture>();
  const tex = (name: string) => { let t = textures.get(name); if (!t) { t = signTexture(name); textures.set(name, t); } return t; };
  const signs: THREE.Mesh[] = [];
  for (let i = 0; i < SIGN_POOL; i++) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true }));
    mesh.visible = false; scene.add(mesh); signs.push(mesh);
  }
  const shown: string[] = [];
  const order = facades.map((_, i) => i);
  function update(px: number, pz: number) {
    const dist = (i: number) => Math.hypot(facades[i].sign.x - px, facades[i].sign.z - pz);
    const near = order.filter((i) => dist(i) < SIGN_RANGE).sort((a, b) => dist(a) - dist(b)).slice(0, SIGN_POOL);
    shown.length = 0;
    signs.forEach((mesh, k) => {
      const i = near[k];
      if (i === undefined) { mesh.visible = false; return; }
      const g = facades[i].sign, name = buildingName(i);
      const mat = mesh.material as THREE.MeshBasicMaterial;
      const t = tex(name);
      if (mat.map !== t) { mat.map = t; mat.needsUpdate = true; }
      mesh.scale.set(g.w, g.h, 1);
      mesh.position.set(g.x + Math.sin(g.rotY) * 0.08, g.y, g.z + Math.cos(g.rotY) * 0.08);
      mesh.rotation.y = g.rotY; mesh.visible = true; shown.push(name);
    });
  }
  return { update, windows: winCount, doors: facades.length, visibleSigns: () => [...shown] };
}
