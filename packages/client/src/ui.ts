import { VEHICLES, VEHICLE_KINDS, VehicleKind, AvatarConfig } from '@vc/shared';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** Thin wrapper over the static HUD in index.html. */
export class Hud {
  readonly vehiclesEl = $('vehicles');
  readonly minimap = $<HTMLCanvasElement>('minimap');
  readonly joystick = $('joystick');
  readonly joyZone = $('joyZone');
  private panelEl = $('panel');
  private panelTitle = $('panelTitle');
  private panelBody = $('panelBody');
  private toastEl = $('toast');
  private toastTimer = 0;
  private statusEl = $('status');
  panelId: string | null = null;
  private onClosePanel: (() => void) | null = null;

  constructor() {
    $('panelClose').addEventListener('click', () => this.closePanel());
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.closePanel(); });
    if (matchMedia('(hover: none) and (pointer: coarse)').matches) { this.joystick.hidden = false; document.body.classList.add('touch'); }
    const hints: Record<string, string> = { me: 'Edit your avatar', btnChat: 'Global chat (Enter)', btnPeople: 'People nearby, mute', btnMic: 'Talk (M)', btnHelp: 'Help and settings', btnGames: 'Play games', btnRoom: 'Rooms: public, private, practice' };
    for (const [id, text] of Object.entries(hints)) { const b = document.getElementById(id); if (b) b.dataset.hint = text; }
    for (const [id, text] of [['minimapHint', 'Minimap: people near you'], ['joyHint', 'Stick: touch anywhere here. Up/down move, left/right turn']]) { const d = document.createElement('div'); d.id = id; d.className = 'hint-chip'; d.textContent = text; document.getElementById('hud')!.appendChild(d); }
  }

  private hornBtn: HTMLButtonElement | null = null;
  buildVehicleBar(onPick: (k: VehicleKind) => void, onHorn?: () => void) {
    this.vehiclesEl.innerHTML = '';
    VEHICLE_KINDS.forEach((k, i) => {
      const b = document.createElement('button');
      b.dataset.vehicle = k; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = `${VEHICLES[k].label}<kbd>${i + 1}</kbd>`;
      b.addEventListener('click', () => onPick(k));
      this.vehiclesEl.appendChild(b);
    });
    if (onHorn) {
      const h = document.createElement('button');
      h.id = 'btnHorn'; h.className = 'horn'; h.dataset.hint = 'Horn (H)';
      h.innerHTML = 'Horn<kbd>H</kbd>';
      h.addEventListener('click', onHorn);
      this.vehiclesEl.appendChild(h); this.hornBtn = h;
    }
  }
  setVehicle(k: VehicleKind) {
    this.vehiclesEl.querySelectorAll('button[data-vehicle]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.vehicle === k)));
    const vb = document.getElementById('btnVehicle'); if (vb) vb.textContent = VEHICLES[k].label;
    if (this.hornBtn) this.hornBtn.innerHTML = `${k === 'cycle' ? 'Bell' : k === 'bike' || k === 'car' ? 'Horn' : 'Whistle'}<kbd>H</kbd>`;
  }  setMe(a: AvatarConfig) {
    $('meName').textContent = a.name;
    $('meMeta').textContent = `${a.age} \u00b7 ${a.gender}`;
  }
  setCount(n: number) { $('count').textContent = String(n); }
  setMic(on: boolean, text?: string) {
    const b = $('btnMic'); b.setAttribute('aria-pressed', String(on));
    b.querySelector('span')!.textContent = text ?? (on ? 'Mic on' : 'Mic off');
  }
  setStatus(text: string | null) { this.statusEl.hidden = !text; this.statusEl.textContent = text ?? ''; }
  toast(msg: string, ms = 2600) {
    this.toastEl.textContent = msg; this.toastEl.classList.add('show');
    clearTimeout(this.toastTimer); this.toastTimer = window.setTimeout(() => this.toastEl.classList.remove('show'), ms);
  }
  on(id: 'me' | 'btnRoom' | 'btnPeople' | 'btnMic' | 'btnGames' | 'btnChat' | 'btnHelp', fn: () => void) { $(id).addEventListener('click', fn); }

  /** Open (or re-render) a side panel. `build` fills the body. */
  openPanel(id: string, title: string, build: (body: HTMLElement) => void, onClose?: () => void) {
    if (this.panelId !== id) this.onClosePanel?.();
    this.panelId = id; this.onClosePanel = onClose ?? null;
    this.panelTitle.textContent = title; this.panelEl.hidden = false;
    this.panelBody.replaceChildren(); build(this.panelBody);
  }
  togglePanel(id: string, title: string, build: (body: HTMLElement) => void, onClose?: () => void) {
    if (this.panelId === id) this.closePanel(); else this.openPanel(id, title, build, onClose);
  }
  closePanel() { this.panelEl.hidden = true; this.panelId = null; this.onClosePanel?.(); this.onClosePanel = null; }
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> & { class?: string } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const { class: cls, ...rest } = props as Record<string, unknown>;
  if (cls) e.className = cls as string;
  Object.assign(e, rest);
  e.append(...kids);
  return e;
}



