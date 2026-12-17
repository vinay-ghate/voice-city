import './style.css';
import { COLLIDERS, MoveState, VEHICLES, VehicleKind, randomSpawn, stepMovement } from '@vc/shared';
import { createWorld, ChaseCamera } from './scene';
import { PlayerModel } from './models';
import { Input } from './input';
import { loadProfile, saveProfile } from './profile';
import { Hud } from './ui';
import { renderEditor } from './editor';

const { profile, isNew } = loadProfile();
const hud = new Hud();
const world = createWorld(document.getElementById('scene') as HTMLCanvasElement);
const cam = new ChaseCamera();

const sp = randomSpawn();
const me: MoveState = { x: sp.x, z: sp.z, ry: Math.random() * Math.PI * 2, speed: 0 };
const myModel = new PlayerModel(profile.avatar, profile.vehicle);
world.scene.add(myModel.root);
cam.yaw = me.ry;

function setVehicle(k: VehicleKind) {
  profile.vehicle = k; myModel.setVehicle(k); hud.setVehicle(k); saveProfile(profile);
}
function setAvatar(a: typeof profile.avatar) {
  profile.avatar = a; myModel.setAvatar(a); hud.setMe(a); saveProfile(profile);
}

hud.buildVehicleBar(setVehicle);
hud.setVehicle(profile.vehicle);
hud.setMe(profile.avatar);
hud.on('me', () => hud.togglePanel('editor', 'Your avatar', (body) => renderEditor(body, profile.avatar, setAvatar)));
if (isNew) hud.toast(`Welcome, ${profile.avatar.name}. Click your name to customize.`, 4500);

const input = new Input(world.renderer.domElement, {
  onVehicle: setVehicle, onMic: () => {}, onRotate: (a, b) => cam.rotate(a, b), onZoom: (d) => cam.zoom(d),
}, hud.joystick);

let last = performance.now();
const vec = { dx: 0, dz: 0 };
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  input.vector(cam.yaw, vec);
  Object.assign(me, stepMovement(me, vec, VEHICLES[profile.vehicle], dt));
  myModel.root.position.set(me.x, 0, me.z);
  myModel.root.rotation.y = me.ry;
  myModel.animate(me.speed, dt);
  cam.update(world.camera, me.x, me.z, dt);
  world.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug and test hook
(window as unknown as { __vc: unknown }).__vc = {
  me, get vehicle() { return profile.vehicle; }, get avatar() { return profile.avatar; },
  colliders: COLLIDERS, setYaw(y: number) { cam.yaw = y; },
  teleport(x: number, z: number) { me.x = x; me.z = z; me.speed = 0; },
};

