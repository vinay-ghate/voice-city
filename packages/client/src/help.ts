import type { Settings } from './settings';
import { el } from './ui';

const KEYS: [string, string][] = [
  ['W / Up', 'Move forward (where your character faces)'], ['S / Down', 'Move backward'], ['A D / Left Right', 'Turn left or right'],
  ['Drag / Q E', 'Look around (the view swings back behind you after a moment)'], ['Wheel / pinch', 'Zoom'],
  ['1 to 5', 'Walk, skates, cycle, bike, car'], ['H', 'Horn, bell or whistle'], ['M', 'Microphone on or off'], ['Enter', 'Open chat'], ['Esc', 'Close a panel'],
];
const BUTTONS: [string, string][] = [
  ['Your name (top left)', 'Change name, age, gender, hair and clothes'], ['Chat', 'Global chat for everyone in the city'], ['People', 'Who is near you, with a mute button for each'],
  ['Mic', 'Turn your microphone on or off. People close to you hear you, quieter with distance'], ['?', 'This help'], ['Games', 'Tag, Ludo, Tic-Tac-Toe, Connect Four, Snakes & Ladders, Race'],
  ['Walk, Skates, Cycle, Bike, Car', 'Pick your vehicle'], ['Horn', 'Honk, ring or whistle. Nearby players hear it'], ['Round map', 'Shows people near you. Dashed circle = how far your voice carries'],
];

/** Help panel: controls, what each button does, and two settings. */
export function renderHelp(body: HTMLElement, settings: Settings, onChange: (s: Settings) => void): void {
  body.replaceChildren();
  const section = (title: string, rows: [string, string][]) => {
    const list = el('div', { class: 'list' });
    for (const [a, b] of rows) list.append(el('div', { class: 'item help-row' }, el('b', {}, a), el('span', { class: 'muted' }, b)));
    body.append(el('h3', { class: 'help-h' }, title), list);
  };

  const hints = el('input', { type: 'checkbox', id: 'opt-hints', checked: settings.hints });
  hints.addEventListener('change', () => { settings = { ...settings, hints: hints.checked }; onChange(settings); });
  const style = el('select', { id: 'opt-controls' },
    el('option', { value: 'character', selected: settings.controls === 'character' }, 'Follow my character (W goes where I face)'),
    el('option', { value: 'camera', selected: settings.controls === 'camera' }, 'Follow the camera (W goes where the screen looks)'));
  style.addEventListener('change', () => { settings = { ...settings, controls: style.value === 'camera' ? 'camera' : 'character' }; onChange(settings); });
  body.append(
    el('h3', { class: 'help-h' }, 'Settings'),
    el('label', { class: 'row' }, 'Movement style', style),
    el('label', { class: 'check' }, hints, ' Highlight and label every button'),
  );
  section('Controls', KEYS);
  section('What the buttons do', BUTTONS);
}
