import { AvatarConfig, BOTTOM_STYLES, GENDERS, HAIR_STYLES, NAME_MAX, PALETTE, TOP_STYLES, randomAvatar, sanitizeAvatar } from '@vc/shared';
import { el } from './ui';

type ColorKey = 'skin' | 'hair' | 'top' | 'bottom' | 'shoes';
const COLOR_FIELDS: { key: ColorKey; label: string; swatches: string[] }[] = [
  { key: 'skin', label: 'Skin', swatches: PALETTE.skin },
  { key: 'hair', label: 'Hair color', swatches: PALETTE.hair },
  { key: 'top', label: 'Top color', swatches: PALETTE.cloth },
  { key: 'bottom', label: 'Bottom color', swatches: PALETTE.cloth },
  { key: 'shoes', label: 'Shoes', swatches: PALETTE.shoes },
];

/** Avatar editor form. Calls onChange with a valid avatar after every edit. */
export function renderEditor(body: HTMLElement, initial: AvatarConfig, onChange: (a: AvatarConfig) => void): void {
  let cfg = { ...initial };
  const commit = (patch: Partial<AvatarConfig>) => { cfg = sanitizeAvatar({ ...cfg, ...patch }); onChange(cfg); };
  const render = () => {
    body.replaceChildren();

    const name = el('input', { type: 'text', maxLength: NAME_MAX, value: cfg.name, id: 'ed-name' });
    name.addEventListener('input', () => { if (name.value.trim()) commit({ name: name.value }); });
    body.append(el('label', { class: 'row' }, 'Name', name));

    const ageVal = el('b', {}, String(cfg.age));
    const age = el('input', { type: 'range', min: '3', max: '99', value: String(cfg.age), id: 'ed-age' });
    age.addEventListener('input', () => { ageVal.textContent = age.value; commit({ age: Number(age.value) }); });
    body.append(el('label', { class: 'row' }, el('span', {}, 'Age ', ageVal), age));

    const select = <T extends string>(label: string, id: string, opts: readonly T[], value: T, key: keyof AvatarConfig) => {
      const s = el('select', { id });
      opts.forEach((o) => s.append(el('option', { value: o, selected: o === value }, o)));
      s.addEventListener('change', () => commit({ [key]: s.value } as Partial<AvatarConfig>));
      body.append(el('label', { class: 'row' }, label, s));
    };
    select('Gender', 'ed-gender', GENDERS, cfg.gender, 'gender');
    select('Hair style', 'ed-hairStyle', HAIR_STYLES, cfg.hairStyle, 'hairStyle');
    select('Top', 'ed-topStyle', TOP_STYLES, cfg.topStyle, 'topStyle');
    select('Bottom', 'ed-bottomStyle', BOTTOM_STYLES, cfg.bottomStyle, 'bottomStyle');

    for (const f of COLOR_FIELDS) {
      const row = el('div', { class: 'swatches' });
      for (const c of f.swatches) {
        const b = el('button', { title: c, type: 'button' });
        b.style.background = c; b.setAttribute('aria-label', `${f.label} ${c}`);
        b.setAttribute('aria-pressed', String(cfg[f.key] === c));
        b.addEventListener('click', () => { commit({ [f.key]: c } as Partial<AvatarConfig>); render(); });
        row.append(b);
      }
      const custom = el('input', { type: 'color', value: cfg[f.key], title: 'Custom color' });
      custom.setAttribute('aria-label', `${f.label} custom`);
      custom.addEventListener('change', () => { commit({ [f.key]: custom.value } as Partial<AvatarConfig>); render(); });
      row.append(custom);
      body.append(el('div', { class: 'row' }, el('span', { class: 'muted' }, f.label), row));
    }

    const random = el('button', { type: 'button', id: 'ed-random' }, 'Randomize');
    random.addEventListener('click', () => { const r = randomAvatar(); cfg = sanitizeAvatar({ ...r, name: cfg.name }); onChange(cfg); render(); });
    body.append(el('div', { class: 'actions' }, random), el('p', { class: 'muted' }, 'Changes are saved in this browser automatically.'));
  };
  render();
}
