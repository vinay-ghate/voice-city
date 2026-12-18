let ctx: AudioContext | null = null;
let hooked = false;

/** One AudioContext for the whole app (voice meters and animal sounds). */
export function getAudioContext(): AudioContext {
  if (!ctx) ctx = new AudioContext({ latencyHint: 'interactive' });
  if (!hooked && typeof window !== 'undefined') {
    hooked = true;
    const resume = () => { void ctx?.resume(); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }
  return ctx;
}
