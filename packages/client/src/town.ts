import * as THREE from 'three';
import { buildingAt, buildingName, facade, generateBuildings, Panel } from '@vc/shared';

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
export function addTownDetail(scene: THREE.Scene, roofs?: THREE.InstancedMesh) {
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
  const winRange: [number, number][] = [];
  facades.forEach((f, i) => {
    const start = wi;
    for (const w of f.windows) { put(windows, wi, w, 0.1); windows.setColorAt(wi, col.set(w.lit ? '#efe1b0' : '#b7cbd6')); wi++; }
    winRange.push([start, wi]);
    put(doors, i, f.door, 0.22);
  });
  scene.add(windows, doors);

  // When the camera is inside a building its walls are not drawn (seen from inside), so hide that building's windows, door, sign and roof too.
  const winBackup = new Float32Array(windows.instanceMatrix.array as Float32Array);
  const doorBackup = new Float32Array(doors.instanceMatrix.array as Float32Array);
  const roofBackup = roofs ? new Float32Array(roofs.instanceMatrix.array as Float32Array) : null;
  let inside = -1, hiddenWindows = 0;
  const setHidden = (i: number, hide: boolean) => {
    const [s, e] = winRange[i];
    const w = windows.instanceMatrix.array as Float32Array;
    for (let k = s; k < e; k++) { if (hide) w.fill(0, k * 16, k * 16 + 16); else w.set(winBackup.subarray(k * 16, k * 16 + 16), k * 16); }
    const d = doors.instanceMatrix.array as Float32Array;
    if (hide) d.fill(0, i * 16, i * 16 + 16); else d.set(doorBackup.subarray(i * 16, i * 16 + 16), i * 16);
    if (roofs && roofBackup) { const r = roofs.instanceMatrix.array as Float32Array; if (hide) r.fill(0, i * 16, i * 16 + 16); else r.set(roofBackup.subarray(i * 16, i * 16 + 16), i * 16); roofs.instanceMatrix.needsUpdate = true; }
    windows.instanceMatrix.needsUpdate = true; doors.instanceMatrix.needsUpdate = true;
    hiddenWindows = hide ? e - s : 0;
  };
  function camera(x: number, y: number, z: number) {
    const i = buildingAt(x, y, z, buildings);
    if (i === inside) return;
    if (inside >= 0) setHidden(inside, false);
    if (i >= 0) setHidden(i, true);
    inside = i;
  }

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
    const near = order.filter((i) => i !== inside && dist(i) < SIGN_RANGE).sort((a, b) => dist(a) - dist(b)).slice(0, SIGN_POOL);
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
  return { update, camera, get inside() { return inside; }, get hiddenWindows() { return hiddenWindows; }, windows: winCount, doors: facades.length, visibleSigns: () => [...shown] };
}


