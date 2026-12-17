import { AvatarConfig, VehicleKind, isVehicle, randomAvatar, sanitizeAvatar } from '@vc/shared';

export const PROFILE_KEY = 'vc.profile.v1';
export interface Profile { avatar: AvatarConfig; vehicle: VehicleKind }
export type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Load the saved profile, or create a random one (random avatar with age and gender) on first visit. */
export function loadProfile(store: Store | null = safeStorage()): { profile: Profile; isNew: boolean } {
  try {
    const raw = store?.getItem(PROFILE_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && typeof o === 'object' && o.avatar) return { profile: { avatar: sanitizeAvatar(o.avatar), vehicle: isVehicle(o.vehicle) ? o.vehicle : 'walk' }, isNew: false };
    }
  } catch { /* corrupt or blocked storage: fall through to a new profile */ }
  const profile: Profile = { avatar: randomAvatar(), vehicle: 'walk' };
  saveProfile(profile, store);
  return { profile, isNew: true };
}

export function saveProfile(p: Profile, store: Store | null = safeStorage()): void {
  try { store?.setItem(PROFILE_KEY, JSON.stringify(p)); } catch { /* storage full or blocked */ }
}

function safeStorage(): Storage | null { try { return window.localStorage; } catch { return null; } }
