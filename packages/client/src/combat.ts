import * as THREE from 'three';
import {
  CombatInfo, MAX_HP, MoveState, RESPAWN_MS, SPAWN_PROTECT_MS, ServerMsg, WEAPONS, WEAPON_KINDS, WeaponKind,
  inSafeZone, isWeapon, resolveShot, streakName,
} from '@vc/shared';
import type { PlayerModel } from './models';
import type { Remotes } from './remote';
import { el, Hud } from './ui';
import { playHitMarker, playHurt, playKill, playKnockout, playShot } from './sounds';

const WEAPON_KEY = 'vc.weapon.v1';
const TRACERS = 24;
const HEAR_SHOTS = 70;

export interface CombatDeps {
  scene: THREE.Scene; hud: Hud; send: (m: { t: 'weapon'; w: WeaponKind } | { t: 'shoot'; yaw: number }) => void;
  selfId: () => string | null; me: MoveState; myModel: PlayerModel; remotes: Remotes;
  aimYaw: () => number; teleport: (x: number, z: number) => void; canvas: HTMLElement;
}

interface Tracer { line: THREE.Line; mat: THREE.LineBasicMaterial; until: number; life: number }

const $ = (id: string) => document.getElementById(id)!;
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA');

/** Client side of combat: input, effects, HUD. The server decides every hit. */
export class Combat {
  mine: CombatInfo = { hp: MAX_HP, kills: 0, deaths: 0, streak: 0, w: 'fists', alive: true };
  shotsSent = 0;
  hitsLanded = 0;
  private lastFire = -1e9;
  private trigger = false;
  private respawnAt = 0;
  private koBy = '';
  private tracers: Tracer[] = [];
  private aim: THREE.Mesh;
  private feed = $('killfeed');
  private safeToastAt = -1e9;
  private hitTimer = 0;

  constructor(private d: CombatDeps) {
    for (let i = 0; i < TRACERS; i++) {
      const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
      const mat = new THREE.LineBasicMaterial({ color: '#e9d8a6', transparent: true, opacity: 0, depthWrite: false });
      const line = new THREE.Line(geo, mat); line.visible = false; line.frustumCulled = false;
      d.scene.add(line); this.tracers.push({ line, mat, until: 0, life: 1 });
    }
    this.aim = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 1).rotateX(-Math.PI / 2).translate(0, 0.06, 0.5),
      new THREE.MeshBasicMaterial({ color: '#3d4852', transparent: true, opacity: 0.22, depthWrite: false }));
    this.aim.visible = false; d.scene.add(this.aim);

    let saved: unknown = null; try { saved = localStorage.getItem(WEAPON_KEY); } catch { /* blocked storage */ }
    this.mine.w = isWeapon(saved) ? saved : 'fists';
    d.myModel.setWeapon(this.mine.w);
    this.paint();
    this.bindInput();
  }

  // ---------- input ----------
  private bindInput() {
    window.addEventListener('keydown', (e) => {
      if (isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === 'f' && !e.repeat) this.pull();
      if (k === 'g' && !e.repeat) this.cycleWeapon();
      if (e.key === 'Tab') { e.preventDefault(); this.toggleScores(); }
    });
    window.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'f') this.trigger = false; });
    window.addEventListener('blur', () => { this.trigger = false; });
    const fire = $('btnFire');
    fire.addEventListener('pointerdown', (e) => { e.preventDefault(); fire.setPointerCapture(e.pointerId); this.pull(); });
    const up = () => { this.trigger = false; };
    fire.addEventListener('pointerup', up); fire.addEventListener('pointercancel', up); fire.addEventListener('lostpointercapture', up);
    // a quick tap or click on the scene (not a camera drag) fires once
    let down: { x: number; y: number; t: number } | null = null;
    this.d.canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    this.d.canvas.addEventListener('pointerup', (e) => {
      if (!down) return;
      const quick = performance.now() - down.t < 280 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6;
      down = null;
      if (quick && e.button === 0) this.fire(performance.now());
    });
    $('btnWeapon').addEventListener('click', () => this.toggleWeapons());
    $('btnScores').addEventListener('click', () => this.toggleScores());
    $('btnWeapon').dataset.hint = 'Pick a weapon (G)';
    $('btnScores').dataset.hint = 'Scoreboard (Tab)';
    fire.dataset.hint = 'Fire (F, or tap the scene)';
  }

  /** Trigger pressed: fire once right away; automatic weapons keep firing while it is held. */
  private pull() { this.fire(performance.now()); this.trigger = WEAPONS[this.mine.w].auto; }

  // ---------- weapons ----------
  setWeapon(w: WeaponKind) {
    if (w === this.mine.w) return;
    this.mine.w = w;
    this.d.myModel.setWeapon(w);
    this.d.send({ t: 'weapon', w });
    try { localStorage.setItem(WEAPON_KEY, w); } catch { /* blocked storage */ }
    this.paint();
    if (this.d.hud.panelId === 'weapons') this.openWeapons();
  }
  cycleWeapon() { this.setWeapon(WEAPON_KINDS[(WEAPON_KINDS.indexOf(this.mine.w) + 1) % WEAPON_KINDS.length]); }
  /** Send the saved weapon to the server after (re)joining. */
  announce() { if (this.mine.w !== 'fists') this.d.send({ t: 'weapon', w: this.mine.w }); }

  toggleWeapons() { if (this.d.hud.panelId === 'weapons') this.d.hud.closePanel(); else this.openWeapons(); }
  openWeapons() {
    this.d.hud.openPanel('weapons', 'Weapons', (body) => {
      body.append(el('p', { class: 'muted' }, 'Aim where the camera looks. Press F, the Fire button, or tap the scene. The plaza around the fountain is a safe zone.'));
      const list = el('div', { class: 'list' });
      for (const w of WEAPON_KINDS) {
        const d = WEAPONS[w];
        const b = el('button', { type: 'button' }, w === this.mine.w ? 'Equipped' : 'Equip');
        b.dataset.weapon = w; b.setAttribute('aria-pressed', String(w === this.mine.w));
        b.addEventListener('click', () => this.setWeapon(w));
        const perSec = (1000 / d.rate).toFixed(d.rate < 1000 ? 1 : 2);
        list.append(el('div', { class: 'item weapon-row' },
          el('span', {}, el('b', {}, d.label), el('br'), el('small', {}, `${d.damage} damage \u00b7 ${perSec}/s \u00b7 range ${d.range}${d.auto ? ' \u00b7 hold to fire' : ''}`)), b));
      }
      body.append(list);
    });
  }

  // ---------- scoreboard ----------
  toggleScores() { if (this.d.hud.panelId === 'scores') this.d.hud.closePanel(); else this.openScores(); }
  openScores() {
    this.d.hud.openPanel('scores', 'Scoreboard', (body) => {
      const rows = [{ id: this.d.selfId() ?? 'me', name: 'You', c: this.mine }, ...[...this.d.remotes.map.values()].map((r) => ({ id: r.id, name: r.avatar.name, c: r.c }))]
        .sort((a, b) => b.c.kills - a.c.kills || a.c.deaths - b.c.deaths || a.name.localeCompare(b.name));
      const list = el('div', { class: 'list', id: 'scoreboard' });
      rows.forEach((r, i) => list.append(el('div', { class: `item score-row${r.name === 'You' ? ' me' : ''}` },
        el('span', {}, `${i + 1}. ${r.name}`, el('br'), el('small', {}, `${WEAPONS[r.c.w].label}${r.c.alive ? '' : ' \u00b7 knocked out'}${r.c.streak >= 2 ? ` \u00b7 streak ${r.c.streak}` : ''}`)),
        el('span', { class: 'score' }, el('b', {}, String(r.c.kills)), ' kills', el('br'), el('small', {}, `${r.c.deaths} knock-outs`)))));
      body.append(list, el('p', { class: 'muted' }, 'Scores last for this visit only. Closing the page or a server restart starts from zero.'));
    });
  }

  // ---------- firing ----------
  get alive() { return this.mine.alive; }
  fire(now: number): boolean {
    const def = WEAPONS[this.mine.w];
    if (!this.mine.alive || now - this.lastFire < def.rate) return false;
    if (inSafeZone(this.d.me.x, this.d.me.z)) {
      if (now - this.safeToastAt > 3000) { this.safeToastAt = now; this.d.hud.toast('No fighting in the safe zone around the fountain'); }
      return false;
    }
    this.lastFire = now;
    const yaw = this.d.aimYaw();
    this.d.send({ t: 'shoot', yaw });
    this.shotsSent++;
    // show your own shot at once: predict where the tracer ends
    const targets = [...this.d.remotes.map.values()].filter((r) => r.c.alive && !inSafeZone(r.pose.x, r.pose.z)).map((r) => ({ id: r.id, x: r.pose.x, z: r.pose.z }));
    const r = resolveShot(this.d.me.x, this.d.me.z, yaw, this.mine.w, targets);
    this.tracer(this.d.me.x, this.d.me.z, yaw, r.dist, this.mine.w, now);
    playShot(this.mine.w, 1);
    return true;
  }

  private tracer(x: number, z: number, yaw: number, dist: number, w: WeaponKind, now: number) {
    if (w === 'fists') return;
    const t = this.tracers.find((q) => q.until < now) ?? this.tracers[0];
    const p = t.line.geometry.getAttribute('position') as THREE.BufferAttribute;
    const sx = x + Math.sin(yaw) * 0.6, sz = z + Math.cos(yaw) * 0.6;
    p.setXYZ(0, sx, 1.3, sz); p.setXYZ(1, x + Math.sin(yaw) * dist, 1.2, z + Math.cos(yaw) * dist); p.needsUpdate = true;
    t.line.geometry.computeBoundingSphere();
    t.mat.color.set(WEAPONS[w].color);
    t.life = w === 'sniper' ? 260 : 140; t.until = now + t.life; t.line.visible = true;
  }

  // ---------- server messages ----------
  private nameOf(id: string) { return id === this.d.selfId() ? 'You' : this.d.remotes.map.get(id)?.avatar.name ?? 'Someone'; }

  /** Returns true if the message was a combat message. */
  handle(m: ServerMsg, now: number): boolean {
    const self = this.d.selfId();
    switch (m.t) {
      case 'weapon': if (m.id !== self) this.d.remotes.setWeapon(m.id, m.w); return true;
      case 'shot': {
        if (m.id === self) return true;                         // already shown when fired
        this.tracer(m.x, m.z, m.yaw, m.d, m.w, now);
        const dist = Math.hypot(m.x - this.d.me.x, m.z - this.d.me.z);
        if (dist < HEAR_SHOTS) playShot(m.w, (1 - dist / HEAR_SHOTS) ** 2 * 0.8);
        return true;
      }
      case 'hp':
        if (m.id === self) {
          this.mine.hp = m.hp; this.d.myModel.setHealth(m.hp);
          if (m.dmg) { playHurt(); this.flash('hurt'); }
        } else {
          this.d.remotes.setHealth(m.id, m.hp);
          if (m.by === self && m.dmg) { this.hitsLanded++; playHitMarker(); this.showHit(m.dmg); }
        }
        this.paint(); return true;
      case 'kill': {
        const killer = this.nameOf(m.killer), victim = this.nameOf(m.victim);
        if (m.victim === self) {
          this.mine.alive = false; this.mine.hp = 0; this.mine.deaths++; this.mine.streak = 0;
          this.d.myModel.setDown(true); this.trigger = false;
          this.respawnAt = now + RESPAWN_MS; this.koBy = `by ${killer} with ${article(WEAPONS[m.w].label)}`;
          playKnockout();
        } else this.d.remotes.knockOut(m.victim);
        if (m.killer === self) { this.mine.kills++; this.mine.streak = m.streak; playKill(); }
        else { const r = this.d.remotes.map.get(m.killer); if (r) { r.c.kills++; r.c.streak = m.streak; } }
        this.addFeed(`${killer} \u2192 ${victim}`, WEAPONS[m.w].label, m.killer === self || m.victim === self);
        const s = streakName(m.streak);
        if (s) this.d.hud.toast(`${killer === 'You' ? 'You are' : `${killer} is`} ${s}! ${m.streak} in a row`, 3500);
        this.paint();
        if (this.d.hud.panelId === 'scores') this.openScores();
        return true;
      }
      case 'respawn':
        if (m.id === self) {
          this.mine.alive = true; this.mine.hp = MAX_HP;
          this.d.teleport(m.x, m.z);
          this.d.myModel.setDown(false); this.d.myModel.setHealth(MAX_HP); this.d.myModel.ghost(SPAWN_PROTECT_MS);
          this.paint();
        } else this.d.remotes.respawn(m.id, m.x, m.z, now);
        return true;
      default: return false;
    }
  }

  /** After (re)joining, take the server's view of my combat state. */
  reset(c: CombatInfo) {
    const w = this.mine.w;
    this.mine = { ...c, w };
    this.d.myModel.setHealth(c.hp); this.d.myModel.setDown(!c.alive); this.d.myModel.ghost(SPAWN_PROTECT_MS);
    this.paint();
    this.announce();
  }

  // ---------- HUD ----------
  private paint() {
    const hp = Math.max(0, Math.round(this.mine.hp));
    ($('hpFill') as HTMLElement).style.width = `${hp}%`;
    $('hpFill').className = hp > 50 ? '' : hp > 25 ? 'mid' : 'low';
    $('hpText').textContent = String(hp);
    $('kd').textContent = `${this.mine.kills} kills \u00b7 ${this.mine.deaths} knock-outs`;
    $('btnWeapon').textContent = WEAPONS[this.mine.w].label;
  }
  private addFeed(text: string, weapon: string, mine: boolean) {
    const row = el('div', { class: `feed-row${mine ? ' mine' : ''}` }, text, el('small', {}, ` ${weapon}`));
    this.feed.prepend(row);
    while (this.feed.children.length > 5) this.feed.lastElementChild!.remove();
    window.setTimeout(() => row.remove(), 7000);
  }
  private showHit(dmg: number) {
    const h = $('hitmark');
    h.textContent = `\u00d7 ${dmg}`; h.classList.add('show');
    clearTimeout(this.hitTimer); this.hitTimer = window.setTimeout(() => h.classList.remove('show'), 350);
  }
  private flash(id: string) { const e = $(id); e.classList.remove('show'); void e.offsetWidth; e.classList.add('show'); }

  /** Every frame: automatic fire, tracer fade, aim line, knock-out countdown. */
  update(now: number) {
    if (this.trigger && WEAPONS[this.mine.w].auto) this.fire(now);
    for (const t of this.tracers) {
      if (!t.line.visible) continue;
      const left = t.until - now;
      if (left <= 0) { t.line.visible = false; continue; }
      t.mat.opacity = Math.min(1, left / t.life) * 0.9;
    }
    const def = WEAPONS[this.mine.w];
    const showAim = this.mine.alive && this.mine.w !== 'fists' && !inSafeZone(this.d.me.x, this.d.me.z);
    this.aim.visible = showAim;
    if (showAim) {
      this.aim.position.set(this.d.me.x, 0, this.d.me.z);
      this.aim.rotation.y = this.d.aimYaw();
      this.aim.scale.set(1, 1, Math.min(def.range, 28));
    }
    const ko = $('koOverlay');
    ko.hidden = this.mine.alive;
    if (!this.mine.alive) {
      $('koTitle').textContent = 'Knocked out';
      $('koText').textContent = `${this.koBy} \u00b7 back in ${Math.max(0, Math.ceil((this.respawnAt - now) / 1000))} s`;
    }
    $('safeBadge').hidden = !inSafeZone(this.d.me.x, this.d.me.z);
  }

  /** Number of tracers currently on screen (test hook). */
  get activeTracers() { return this.tracers.filter((t) => t.line.visible).length; }
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? `an ${w}` : `a ${w}`);

