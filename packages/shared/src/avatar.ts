export type Gender = 'female' | 'male' | 'nonbinary';
export const GENDERS: Gender[] = ['female', 'male', 'nonbinary'];
export const HAIR_STYLES = ['none', 'short', 'long', 'bun', 'curly'] as const;
export const TOP_STYLES = ['tee', 'longsleeve', 'hoodie', 'tank'] as const;
export const BOTTOM_STYLES = ['pants', 'shorts', 'skirt'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export type TopStyle = (typeof TOP_STYLES)[number];
export type BottomStyle = (typeof BOTTOM_STYLES)[number];

export interface AvatarConfig {
  name: string;
  age: number;
  gender: Gender;
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  topStyle: TopStyle;
  bottom: string;
  bottomStyle: BottomStyle;
  shoes: string;
}

/** Muted palettes. Users can also pick any custom color. */
export const PALETTE = {
  skin: ['#f2d3b8', '#e3b995', '#c9946b', '#a46f4c', '#7a4e34', '#53341f'],
  hair: ['#2f2a28', '#5a4033', '#8a6446', '#c2a06b', '#d9d2c4', '#8c8f94', '#9b5b4a'],
  cloth: ['#8aa28f', '#7c93a8', '#c7b79a', '#b59a8f', '#9aa6b8', '#d6c9a8', '#a8b5a0', '#6f7f8f', '#cdbfb2', '#8f9c86'],
  shoes: ['#4a4f55', '#6b5f55', '#c9c2b4', '#3d4852'],
};

const ADJ = ['Calm', 'Quiet', 'Gentle', 'Sunny', 'Misty', 'Cozy', 'Bright', 'Mellow', 'Swift', 'Kind'];
const NOUN = ['Fox', 'Otter', 'Heron', 'Maple', 'Pebble', 'Willow', 'Finch', 'Cedar', 'Panda', 'Lark'];
const HEX = /^#[0-9a-fA-F]{6}$/;
export const NAME_MAX = 20;

type Rng = () => number;
const pick = <T,>(a: readonly T[], r: Rng): T => a[Math.min(a.length - 1, Math.floor(r() * a.length))];

export function randomName(rng: Rng = Math.random): string {
  return `${pick(ADJ, rng)} ${pick(NOUN, rng)}`;
}

export function randomAvatar(rng: Rng = Math.random): AvatarConfig {
  return {
    name: randomName(rng),
    age: 6 + Math.floor(rng() * 70),
    gender: pick(GENDERS, rng),
    skin: pick(PALETTE.skin, rng),
    hair: pick(PALETTE.hair, rng),
    hairStyle: pick(HAIR_STYLES, rng),
    top: pick(PALETTE.cloth, rng),
    topStyle: pick(TOP_STYLES, rng),
    bottom: pick(PALETTE.cloth, rng),
    bottomStyle: pick(BOTTOM_STYLES, rng),
    shoes: pick(PALETTE.shoes, rng),
  };
}

const color = (v: unknown, fallback: string) => (typeof v === 'string' && HEX.test(v) ? v.toLowerCase() : fallback);
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T =>
  typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;

/** Always returns a valid avatar, whatever the input. Used on the server and when loading from storage. */
export function sanitizeAvatar(input: unknown, rng: Rng = Math.random): AvatarConfig {
  const d = randomAvatar(rng);
  if (!input || typeof input !== 'object') return d;
  const i = input as Record<string, unknown>;
  let name = typeof i.name === 'string' ? i.name.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, NAME_MAX) : '';
  if (!name) name = d.name;
  const ageN = typeof i.age === 'number' && Number.isFinite(i.age) ? Math.round(i.age) : d.age;
  return {
    name,
    age: Math.min(99, Math.max(3, ageN)),
    gender: oneOf(i.gender, GENDERS, d.gender),
    skin: color(i.skin, d.skin),
    hair: color(i.hair, d.hair),
    hairStyle: oneOf(i.hairStyle, HAIR_STYLES, d.hairStyle),
    top: color(i.top, d.top),
    topStyle: oneOf(i.topStyle, TOP_STYLES, d.topStyle),
    bottom: color(i.bottom, d.bottom),
    bottomStyle: oneOf(i.bottomStyle, BOTTOM_STYLES, d.bottomStyle),
    shoes: color(i.shoes, d.shoes),
  };
}

/** Body height multiplier from age: children are shorter, adults 1.0, seniors slightly shorter. */
export function heightScale(age: number): number {
  if (age >= 18) return age > 65 ? Math.max(0.94, 1 - (age - 65) * 0.002) : 1;
  return 0.55 + 0.45 * Math.max(0, (age - 3) / 15);
}
