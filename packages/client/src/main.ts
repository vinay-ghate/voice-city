import './style.css';
import { Body, COLLIDERS, animalPose, collideWithPlayers, VEHICLES as VEH, GameView, IceServer, MoveState, ServerMsg, VEHICLES, VEHICLE_KINDS, VehicleKind, randomSpawn, stepDrive, stepMovement } from '@vc/shared';
import { createWorld, ChaseCamera } from './scene';
import { PlayerModel, nameLabel } from './models';
import { Input } from './input';
import { loadProfile, saveProfile } from './profile';
import { Hud } from './ui';
import { renderEditor } from './editor';
import { Net } from './net';
import { Remotes } from './remote';
import { Minimap } from './minimap';
import { renderPeople } from './people';
import { VoiceManager } from './voice';
import { DROP_RADIUS } from './voicePlan';
import { voiceModeFor } from '@vc/shared';
import { gameChip, myGame, renderGames } from './games';
import { nextCheckpoint } from './moreGames';
import { addTownDetail } from './town';
import { Animals } from './animals';
import { Chat } from './chat';
import { playBump, playHorn } from './sounds';
import { loadSettings, saveSettings, Settings } from './settings';
import { renderHelp } from './help';
import { getAudioContext } from './audioCtx';
import { Combat } from './combat';
import { setupScreenGate } from './screenGate';
import { RoomControl } from './rooms';
import * as THREE from 'three';

const { profile, isNew } = loadProfile();
const hud = new Hud();
// phones must play full screen and in landscape (the Hud marks touch screens with body.touch)
const screenGate = setupScreenGate(document.body.classList.contains('touch'), () => { void getAudioContext().resume(); });
const world = createWorld(document.getElementById('scene') as HTMLCanvasElement);
const cam = new ChaseCamera();
const minimap = new Minimap(hud.minimap);
const town = addTownDetail(world.scene, world.roofs);
const animals = new Animals(world.scene);

const sp = randomSpawn();
const me: MoveState = { x: sp.x, z: sp.z, ry: Math.random() * Math.PI * 2, speed: 0 };
const myModel = new PlayerModel(profile.avatar, profile.vehicle);
world.scene.add(myModel.root);
cam.yaw = me.ry;

const remotes = new Remotes(world.scene);
const combat = new Combat({
  scene: world.scene, hud, send: (m) => net.send(m), selfId: () => selfId, me, myModel, remotes,
  aimYaw: () => cam.yaw, canvas: world.renderer.domElement, camera: world.camera,
  teleport: (x, z) => { me.x = x; me.z = z; me.speed = 0; sendState(true); },
});
const muted = new Set<string>();
let selfId: string | null = null;
const chat = new Chat(hud, () => selfId, muted, (text) => net.send({ t: 'chat', text }));
hud.on('btnChat', () => chat.toggle());
hud.on('btnHelp', () => hud.togglePanel('help', 'Help and settings', (b) => renderHelp(b, settings, applySettings, { voiceReport, testSound: () => { void getAudioContext().resume(); playHorn('car', 0.5); } })));
window.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement)) { e.preventDefault(); chat.open(); } });
const voice: VoiceManager = new VoiceManager({
  send: (to, data) => net.send({ t: 'signal', to, data }),
  selfId: () => selfId,
  ice: () => ice,
  allow: (id): boolean => { const r = remotes.map.get(id); return !!r && !r.bot && (voice.mode === 'room' || Math.hypot(r.pose.x - me.x, r.pose.z - me.z) <= DROP_RADIUS); },
});
let ice: IceServer[] = [];
let games: GameView[] = [];
let avatarTimer = 0;

const refreshCount = () => hud.setCount(1 + remotes.map.size);

const settings = loadSettings();
document.body.classList.toggle('hints', settings.hints);
const applySettings = (s: Settings) => { Object.assign(settings, s); saveSettings(settings); document.body.classList.toggle('hints', settings.hints); };

let hornsHeard = 0, hornsPlayed = 0, lastHornAt = 0;
const HORN_TEXT: Record<VehicleKind, string> = { walk: 'Hey!', skates: 'Hey!', cycle: 'Ring ring!', bike: 'Beep beep!', car: 'Honk!' };
function bubble(root: THREE.Object3D, text: string) {
  const s = nameLabel(text); s.scale.set(1.6, 0.35, 1); s.position.set(0, 3.4, 0); root.add(s);
  window.setTimeout(() => { root.remove(s); (s.material as THREE.SpriteMaterial).dispose(); }, 1300);
}
function doHorn() {
  const t = performance.now(); if (t - lastHornAt < 400) return; lastHornAt = t;
  net.send({ t: 'horn' });
  if (playHorn(profile.vehicle, 1)) hornsPlayed++;       // you hear your own horn at once
  bubble(myModel.root, HORN_TEXT[profile.vehicle]);
}
function onHorn(id: string, v: VehicleKind) {
  if (id === selfId) return;
  const r = remotes.map.get(id); if (!r) return;
  const d = Math.hypot(r.pose.x - me.x, r.pose.z - me.z);
  hornsHeard++;
  if (playHorn(v, d >= 45 ? 0 : (1 - d / 45) ** 2)) hornsPlayed++;
  if (d < 60) bubble(r.model.root, HORN_TEXT[v]);
}

function setVehicle(k: VehicleKind) {
  profile.vehicle = k; myModel.setVehicle(k); hud.setVehicle(k); saveProfile(profile);
}
function setAvatar(a: typeof profile.avatar) {
  profile.avatar = a; myModel.setAvatar(a); hud.setMe(a); saveProfile(profile);
  clearTimeout(avatarTimer); avatarTimer = window.setTimeout(() => net.send({ t: 'avatar', avatar: a }), 300);
}

let lastStatus = '', lastIt = '';
const chip = document.getElementById('gamechip')!;
const raceMarker = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 40, 28, 1, true), new THREE.MeshBasicMaterial({ color: '#8aa28f', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
raceMarker.visible = false; world.scene.add(raceMarker);
function gamesChanged() {
  const cp = nextCheckpoint(myGame(games, selfId), selfId);
  raceMarker.visible = !!cp; minimap.marker = cp;
  if (cp) raceMarker.position.set(cp[0], 20, cp[1]);
  const g = myGame(games, selfId);
  const text = gameChip(g);
  chip.hidden = !text; chip.textContent = text ?? '';
  const st = g ? g.status : '';
  if (g && st === 'playing' && lastStatus !== 'playing') gamesPanel();
  else if (hud.panelId === 'games') gamesPanel();
  lastStatus = st;
  const it = g?.tag && !g.tag.ended ? g.tag.it ?? '' : '';
  if (it && it !== lastIt && it === selfId) hud.toast('You are it! Catch someone.');
  lastIt = it;
}
const gamesPanel = () => hud.openPanel('games', 'Games', (b) => renderGames(b, { games, selfId, send: (a) => net.send({ t: 'game', a }) }));
hud.on('btnGames', () => (hud.panelId === 'games' ? hud.closePanel() : gamesPanel()));
const rooms = new RoomControl(document.getElementById('btnRoom')!, (room) => net.send({ t: 'join', avatar: profile.avatar, room }));
const roomsPanel = () => hud.openPanel('rooms', 'Rooms', (b) => rooms.render(b, (t) => hud.toast(t, 3500)));
hud.on('btnRoom', () => (hud.panelId === 'rooms' ? hud.closePanel() : roomsPanel()));
const ROOM_TOAST = { public: 'You are in the public city', private: 'Private room {code}: everyone here hears each other. Share the code or the invite link (Rooms button).', practice: 'Practice: bots hunt you. Every 10 knock-outs they get tougher. The ring around the fountain is safe.' };

function onMsg(m: ServerMsg) {
  const now = performance.now();
  if (combat.handle(m, now)) return;
  switch (m.t) {
    case 'welcome':
      selfId = m.id; ice = m.ice; games = m.games; chat.reset(m.chat);
      remotes.clear();
      voice.mode = voiceModeFor(m.room.kind); minimap.voiceCircle = voice.mode === 'near';
      if (rooms.arrived(m.room)) { voice.closeAll(); muted.clear(); hud.toast(ROOM_TOAST[m.room.kind].replace('{code}', m.room.code ?? ''), 4500); }
      if (hud.panelId === 'rooms') roomsPanel();
      gamesChanged();
      for (const p of m.players) {
        if (p.id === m.id) {
          me.x = p.state.x; me.z = p.state.z; me.speed = 0;
          combat.reset(p.c);
          if (p.avatar.name !== profile.avatar.name) { setAvatar({ ...profile.avatar, name: p.avatar.name }); hud.toast(`That name was taken, so you are ${p.avatar.name}`, 4000); }
        }
        else remotes.add(p, now);
      }
      sendState(true);
      refreshCount();
      break;
    case 'joined': remotes.add(m.player, now); refreshCount(); break;
    case 'left': remotes.remove(m.id); muted.delete(m.id); voice.closePeer(m.id); refreshCount(); break;
    case 'signal': void voice.onSignal(m.from, m.data); break;
    case 'chat': chat.push(m.msg); break;
    case 'horn': onHorn(m.id, m.v); break;
    case 'snap': remotes.snap(m.p, selfId, now); break;
    case 'avatar': remotes.setAvatar(m.id, m.avatar); break;
    case 'games': games = m.list; gamesChanged(); break;
    case 'game': games = [...games.filter((g) => g.id !== m.game.id), m.game]; gamesChanged(); break;
    case 'practice':
      if (m.level > (rooms.practice?.level ?? 1)) hud.toast(`Level ${m.level}: ${m.bots} bots, faster and sharper`, 3500);
      rooms.setPractice(m.level, m.bots, m.kills, m.next);
      if (hud.panelId === 'rooms') roomsPanel();
      break;
    case 'error': hud.toast(m.msg); if (rooms.pending) { rooms.failed(); if (hud.panelId === 'rooms') roomsPanel(); } break;
    default: break;
  }
}

const net = new Net(Net.defaultUrl(), {
  hello: () => ({ t: 'join', avatar: profile.avatar, room: rooms.choice }),
  onMsg,
  onStatus: (s) => {
    hud.setStatus(s === 'online' ? null : s === 'connecting' ? 'Connecting...' : 'Offline, reconnecting...');
    if (s !== 'online') { voice.closeAll(); remotes.clear(); selfId = null; refreshCount(); }
  },
});

hud.buildVehicleBar(setVehicle, doHorn);
hud.setVehicle(profile.vehicle);
// touch screens: the round thumb buttons above Fire
document.getElementById('btnNextWeapon')!.addEventListener('click', () => combat.cycleWeapon());
document.getElementById('btnVehicle')!.addEventListener('click', () => setVehicle(VEHICLE_KINDS[(VEHICLE_KINDS.indexOf(profile.vehicle) + 1) % VEHICLE_KINDS.length]));
document.getElementById('btnHornT')!.addEventListener('click', () => doHorn());
hud.setMe(profile.avatar);
hud.on('me', () => hud.togglePanel('editor', 'Your avatar', (body) => renderEditor(body, profile.avatar, setAvatar)));
async function voiceReport() {
  const peers = await Promise.all(voice.info().map(async (p) => ({ ...p, name: remotes.map.get(p.id)?.avatar.name ?? 'Player', bytes: await voice.received(p.id) })));
  return { mic: voice.micOn, audio: getAudioContext().state, peers };
}
// Tell the user when voice to someone cannot connect, instead of failing silently.
const warned = new Map<string, number>();
window.setInterval(() => {
  for (const p of voice.info()) {
    if (p.state !== 'failed' && p.ice !== 'failed') continue;
    if (performance.now() - (warned.get(p.id) ?? -1e9) < 60000) continue;
    warned.set(p.id, performance.now());
    hud.toast(`Voice to ${remotes.map.get(p.id)?.avatar.name ?? 'a player'} cannot connect: a network is blocking direct voice.`, 6000);
  }
}, 2000);
const speaking = (id: string) => voice.speaking(id);
async function toggleMic() {
  if (voice.micOn) { await voice.setMic(false); hud.setMic(false); return; }
  hud.setMic(false, 'Starting...');
  try { await voice.setMic(true); hud.setMic(true); }
  catch (e) { hud.setMic(false); hud.toast(e instanceof Error && e.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in your browser to talk.' : e instanceof Error ? e.message : 'Microphone unavailable', 4500); }
}
hud.on('btnMic', () => { void toggleMic(); });
const voiceText = (id: string) => { const p = voice.info().find((x) => x.id === id); return !p ? '' : p.state === 'connected' ? 'voice on' : p.state === 'failed' || p.ice === 'failed' ? 'voice failed' : 'voice connecting'; };
const peoplePanel = () => hud.openPanel('people', 'People nearby', (b) => renderPeople(b, remotes.map, me, muted, speaking, (id) => { muted.has(id) ? muted.delete(id) : muted.add(id); peoplePanel(); }, voiceText));
hud.on('btnPeople', () => (hud.panelId === 'people' ? hud.closePanel() : peoplePanel()));
if (isNew) hud.toast(`Welcome, ${profile.avatar.name}. Click your name to customize, ? for help.`, 4500);

const input = new Input(world.renderer.domElement, {
  onVehicle: setVehicle, onHorn: doHorn, onMic: () => { void toggleMic(); }, onRotate: (a, b) => cam.rotate(a, b), onZoom: (d) => cam.zoom(d),
}, hud.joystick, hud.joyZone);

let sentAt = 0, sentX = NaN, sentZ = NaN, sentRy = NaN, sentV = '';
function sendState(force = false) {
  const now = performance.now();
  const changed = Math.abs(me.x - sentX) > 0.02 || Math.abs(me.z - sentZ) > 0.02 || Math.abs(me.ry - sentRy) > 0.02 || profile.vehicle !== sentV;
  if (!force && now - sentAt < 66) return;
  if (!force && !changed && now - sentAt < 1000) return;
  sentAt = now; sentX = me.x; sentZ = me.z; sentRy = me.ry; sentV = profile.vehicle;
  net.send({ t: 'state', state: { x: me.x, z: me.z, ry: me.ry, v: profile.vehicle, s: me.speed } });
}

const bodies: Body[] = [];
let bumps = 0, lastBump = 0;
let last = performance.now(), mapAt = 0, peopleAt = 0, voiceAt = 0, signAt = -1000;
const vec = { dx: 0, dz: 0 };
const axes = { fwd: 0, turn: 0 };
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!combat.alive) {
    me.speed = 0;                     // knocked out: lie still until the respawn
  } else if (settings.controls === 'character') {
    // W goes where the character faces, A and D turn it, and the camera swings back behind it
    Object.assign(me, stepDrive(me, input.axes(axes), VEHICLES[profile.vehicle], dt));
    cam.follow(me.ry, dt, now);
  } else {
    input.vector(cam.yaw, vec);
    Object.assign(me, stepMovement(me, vec, VEHICLES[profile.vehicle], dt));
  }
  if (remotes.map.size) {
    let n = 0;
    for (const r of remotes.map.values()) { if (!r.c.alive) continue; const b = (bodies[n] ??= { x: 0, z: 0, radius: 0 }); b.x = r.pose.x; b.z = r.pose.z; b.radius = VEH[r.v].radius; n++; }
    bodies.length = n;
    const c = collideWithPlayers(me, VEHICLES[profile.vehicle].radius, bodies);
    if (c.hit) {
      me.x = c.x; me.z = c.z; me.speed = c.speed; bumps++;
      if (c.impact > 2 && now - lastBump > 400) { lastBump = now; playBump(Math.min(1, c.impact / 12)); }
    }
  }
  myModel.root.position.set(me.x, 0, me.z);
  myModel.root.rotation.y = me.ry;
  myModel.animate(me.speed, dt);
  remotes.update(now, dt);
  animals.update(Date.now(), me.x, me.z);
  if (now - signAt > 400) { signAt = now; town.update(me.x, me.z); }
  combat.update(now);
  if (combat.alive) sendState();
  cam.update(world.camera, me.x, me.z, dt);
  town.camera(world.camera.position.x, world.camera.position.y, world.camera.position.z);
  world.render();
  if (now - mapAt > 66) { mapAt = now; minimap.draw(me.x, me.z, cam.yaw, me.ry, remotes.map.values(), profile.avatar.top); }
  if (now - voiceAt > 100) { voiceAt = now; voice.update(me, [...remotes.map.values()].filter((r) => !r.bot).map((r) => ({ id: r.id, x: r.pose.x, z: r.pose.z })), muted, now); }
  if (now - peopleAt > 1000) { peopleAt = now; if (hud.panelId === 'people') peoplePanel(); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
net.start();

// Debug and test hook
(window as unknown as { __vc: unknown }).__vc = {
  me, colliders: COLLIDERS, setYaw(y: number) { cam.yaw = y; }, get yaw() { return cam.yaw; }, get zoom() { return cam.dist; },
  get vehicle() { return profile.vehicle; }, get avatar() { return profile.avatar; },
  voice: { get mode() { return voice.mode; }, info: () => voice.info(), received: (id: string) => voice.received(id), get micOn() { return voice.micOn; } },
  mute(id: string, on: boolean) { if (on) muted.add(id); else muted.delete(id); },
  chat: { get messages() { return chat.messages.map((x) => ({ name: x.name, text: x.text })); }, get unread() { return chat.unreadCount; } },
  audioState: () => getAudioContext().state,
  /** visible thin flat meshes lying on the ground near the player (the old aim line), for tests */
  groundLines: () => world.scene.children.filter((o) => (o as THREE.Mesh).isMesh && o.visible && (o as THREE.Mesh).geometry?.type === 'PlaneGeometry' && Math.abs(o.position.x - me.x) < 1 && Math.abs(o.position.z - me.z) < 1).length,
  get joy() { return { ...input.joy }; },
  get gate() { return screenGate.state; },
  get bumps() { return bumps; },
  horn: { get heard() { return hornsHeard; }, get played() { return hornsPlayed; }, press: () => doHorn() }, settings,
  get raceTarget() { return minimap.marker; },
  town: { windows: town.windows, doors: town.doors, signs: () => town.visibleSigns(), get inside() { return town.inside; }, get hiddenWindows() { return town.hiddenWindows; } },
  animals: { count: animals.list.length, kinds: [...new Set(animals.list.map((a) => a.kind))], get played() { return animals.played; }, get last() { return animals.lastCall; }, call: (i: number) => animals.call(i, me.x, me.z, Date.now()), pose: (i: number) => animalPose(animals.list[i], Date.now() / 1000) },
  practice: () => (rooms.practice ? { ...rooms.practice } : null),
  room: { get current() { return rooms.current; }, get link() { return rooms.inviteLink(); }, go: (c: Parameters<RoomControl['go']>[0]) => rooms.go(c) },
  get id() { return selfId; }, get minimapCount() { return minimap.drawn; }, get online() { return net.status === 'online'; }, get ice() { return ice; }, get games() { return games; },
  players: () => [...remotes.map.values()].map((r) => ({ id: r.id, bot: r.bot, name: r.avatar.name, age: r.avatar.age, gender: r.avatar.gender, x: r.pose.x, z: r.pose.z, v: r.v, hp: r.c.hp, alive: r.c.alive, kills: r.c.kills, deaths: r.c.deaths, w: r.c.w, down: r.model.isDown, held: r.model.weaponKind })),
  combat: { get me() { return { ...combat.mine }; }, fire: () => combat.fire(performance.now()), weapon: (w: string) => combat.setWeapon(w as never), get shots() { return combat.shotsSent; }, get hits() { return combat.hitsLanded; }, get tracers() { return combat.activeTracers; }, get fx() { return combat.fx; }, get aim() { return { ...combat.aim }; }, get held() { return myModel.weaponKind; }, get down() { return myModel.isDown; } },
  teleport(x: number, z: number, ry?: number) { me.x = x; me.z = z; me.speed = 0; if (ry !== undefined) { me.ry = ry; cam.yaw = ry; } },
};


















