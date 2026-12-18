export const SETTINGS_KEY = 'vc.settings.v1';
export type ControlStyle = 'character' | 'camera';
export interface Settings { controls: ControlStyle; hints: boolean }
export type SettingsStore = { getItem(k: string): string | null; setItem(k: string, v: string): void };

export const DEFAULT_SETTINGS: Settings = { controls: 'character', hints: false };

export function sanitizeSettings(o: unknown): Settings {
  const r = (o && typeof o === 'object' ? o : {}) as Record<string, unknown>;
  return { controls: r.controls === 'camera' ? 'camera' : 'character', hints: r.hints === true };
}

export function loadSettings(store: SettingsStore | null = safe()): Settings {
  try { const raw = store?.getItem(SETTINGS_KEY); if (raw) return sanitizeSettings(JSON.parse(raw)); } catch { /* corrupt or blocked storage */ }
  return { ...DEFAULT_SETTINGS };
}
export function saveSettings(s: Settings, store: SettingsStore | null = safe()): void {
  try { store?.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch { /* storage full or blocked */ }
}
function safe(): Storage | null { try { return window.localStorage; } catch { return null; } }
