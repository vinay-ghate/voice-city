export type GateState = 'none' | 'tap' | 'rotate';
export interface ScreenFacts {
  /** a phone or tablet (touch, no hover) */
  touch: boolean;
  /** the browser lets pages go full screen (iPhone Safari does not) */
  fullscreenSupported: boolean;
  isFullscreen: boolean;
  /** opened from the home screen as an app: already full screen */
  standalone: boolean;
  portrait: boolean;
}

/**
 * Phones must play full screen and in landscape.
 * - 'tap': ask for a tap to enter full screen (browsers only allow full screen after a tap) and lock landscape.
 * - 'rotate': the phone is upright; ask to turn it sideways.
 * - 'none': play.
 */
export function gateState(f: ScreenFacts): GateState {
  if (!f.touch) return 'none';
  if (f.fullscreenSupported && !f.isFullscreen && !f.standalone) return 'tap';
  if (f.portrait) return 'rotate';
  return 'none';
}

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type FsDocument = Document & { webkitFullscreenElement?: Element | null };
type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

function facts(touch: boolean): ScreenFacts {
  const el = document.documentElement as FsElement, doc = document as FsDocument;
  return {
    touch,
    fullscreenSupported: !!(el.requestFullscreen || el.webkitRequestFullscreen) && document.fullscreenEnabled !== false,
    isFullscreen: !!(doc.fullscreenElement || doc.webkitFullscreenElement),
    standalone: matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true,
    portrait: matchMedia('(orientation: portrait)').matches,
  };
}

/** Enter full screen and lock landscape. Must be called from a tap. Failures are fine: the rotate screen covers the rest. */
export async function enterLandscapeFullscreen(): Promise<{ fullscreen: boolean; locked: boolean }> {
  const el = document.documentElement as FsElement;
  let fullscreen = false, locked = false;
  try {
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
    else await el.webkitRequestFullscreen?.();
    fullscreen = true;
  } catch { /* the browser said no */ }
  try {
    const o = screen.orientation as LockableOrientation | undefined;
    if (o?.lock) { await o.lock('landscape'); locked = true; }
  } catch { /* not supported, e.g. not in full screen or on iOS */ }
  return { fullscreen, locked };
}

/** Show the right screen on phones and keep it up to date. Returns the current state for tests. */
export function setupScreenGate(touch: boolean, onTap: () => void) {
  const gate = document.getElementById('gate')!;
  const tapBox = document.getElementById('gateTap')!;
  const rotateBox = document.getElementById('gateRotate')!;
  let state: GateState = 'none';
  const render = () => {
    const f = facts(touch);
    state = gateState(f);
    gate.hidden = state === 'none';
    tapBox.hidden = state !== 'tap';
    rotateBox.hidden = state !== 'rotate';
    document.getElementById('gateIosTip')!.hidden = !(touch && !f.fullscreenSupported && !f.standalone);
    document.body.classList.toggle('gated', state !== 'none');
  };
  document.getElementById('gateButton')!.addEventListener('click', async () => {
    onTap();
    await enterLandscapeFullscreen();
    render();
  });
  document.addEventListener('fullscreenchange', render);
  document.addEventListener('webkitfullscreenchange', render);
  matchMedia('(orientation: portrait)').addEventListener('change', render);
  window.addEventListener('resize', render);
  render();
  return { get state() { return state; }, render };
}
