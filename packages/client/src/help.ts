import type { Settings } from './settings';
import { el } from './ui';

const KEYS: [string, string][] = [
  ['W / Up', 'Move forward (where your character faces)'], ['S / Down', 'Move backward'], ['A D / Left Right', 'Turn left or right'],
  ['Drag / Q E', 'Look around (the view swings back behind you after a moment)'], ['Wheel / pinch', 'Zoom'],
  ['1 to 5', 'Walk, skates, cycle, bike, car'], ['F / tap the scene', 'Fire (hold F for the SMG and water blaster)'], ['6 7 8 9 0 -', 'Fists, pistol, SMG, shotgun, sniper, water blaster'], ['G', 'Next weapon'], ['Tab', 'Scoreboard'], ['H', 'Horn, bell or whistle'], ['M', 'Microphone on or off'], ['Enter', 'Open chat'], ['Esc', 'Close a panel'],
];
const BUTTONS: [string, string][] = [
  ['Your name (top left)', 'Change name, age, gender, hair and clothes'], ['Chat', 'Global chat for everyone in the city'], ['People', 'Who is near you, with a mute button for each'],
  ['Mic', 'Turn your microphone on or off. In the public city people close to you hear you, quieter with distance; in a private room everyone in the room hears you'], ['?', 'This help'], ['Games', 'Tag, Ludo, Tic-Tac-Toe, Connect Four, Snakes & Ladders, Race'], ['Weapon (bottom left)', 'Pick fists, pistol, SMG, shotgun, sniper or water blaster. Each has its own damage, speed and range'], ['Scores', 'Kills and knock-outs for this visit'], ['Room (Public, Room K7QM2)', 'Rooms: stay in the public city with everyone, create a private room and share its code or invite link, or join a room with a code. Players, chat, games and voice stay inside a room. In a private room everyone hears everyone, near or far; in the public city only people near you'], ['Practice (in Rooms)', 'A room of your own with bots that roam the city and fight you when they spot you nearby. Every 10 bots you knock out the level rises: more bots, faster, better aim, and better guns (fists and pistol first, the sniper from level 7). Their bullets do less damage than a player\u2019s. Rest in the safe ring around the fountain'], ['Fire', 'Shoot where the camera looks. With a gun out, a dot shows where the shot lands; it turns into a rose ring on anyone in your line of fire'], ['On a phone', 'Plays full screen with the phone sideways. Left thumb: touch anywhere on the lower left and the joystick appears under it (up and down move, left and right turn). Right thumb: Fire, and the round buttons above it for next weapon, vehicle and horn. Drag the scene to look around, pinch to zoom'], ['Health bar (top left)', 'At 0 you are knocked out and come back somewhere else after 3 s. Health slowly returns if you are not hit for 6 s. The ring around the fountain is a safe zone'],
  ['Walk, Skates, Cycle, Bike, Car', 'Pick your vehicle'], ['Horn', 'Honk, ring or whistle. Nearby players hear it'], ['Round map', 'Shows people near you. Dashed circle = how far your voice carries (hidden in private rooms, where everyone hears you)'],
];

/** Help panel: controls, what each button does, and two settings. */
export interface VoiceReport { mic: boolean; audio: string; peers: { name: string; state: string; ice: string; playing: boolean; blocked: boolean; gain: number; bytes: number }[] }
export interface HelpTools { voiceReport: () => Promise<VoiceReport>; testSound: () => void }

const peerText = (p: VoiceReport['peers'][number]) => {
  if (p.blocked) return 'your browser blocked playback: click anywhere on the page';
  if (p.state === 'connected') return p.bytes > 0 ? (p.gain > 0 ? 'connected, receiving audio' : 'connected, but out of hearing range') : 'connected, but they are silent (their mic is off or muted)';
  if (p.state === 'failed' || p.state === 'disconnected' || p.ice === 'failed') return 'cannot connect: a network blocks direct voice (a relay server is needed)';
  return 'connecting...';
};

export function renderHelp(body: HTMLElement, settings: Settings, onChange: (s: Settings) => void, tools?: HelpTools): void {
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
  if (tools) {
    const report = el('div', { class: 'list', id: 'voice-report' });
    const test = el('button', { type: 'button', id: 'voice-test' }, 'Play test sound');
    test.addEventListener('click', () => tools.testSound());
    body.append(el('h3', { class: 'help-h' }, 'Voice check'), report, el('div', { class: 'actions' }, test));
    const paint = async () => {
      const r = await tools.voiceReport();
      const rows: [string, string][] = [
        ['Microphone', r.mic ? 'on' : 'off (press the Mic button to talk)'],
        ['Sound output', r.audio === 'running' ? 'ready' : 'waiting for a click or key press'],
      ];
      if (!r.peers.length) rows.push(['Nearby voice', 'nobody within reach: stand inside the dashed circle on the minimap']);
      for (const p of r.peers) rows.push([p.name, peerText(p)]);
      report.replaceChildren(...rows.map(([a, b]) => el('div', { class: 'item help-row' }, el('b', {}, a), el('span', { class: 'muted' }, b))));
    };
    void paint();
    const timer = window.setInterval(() => { if (!body.isConnected) { clearInterval(timer); return; } void paint(); }, 2000);
  }
  section('Controls', KEYS);
  section('What the buttons do', BUTTONS);

  // ---------- about ----------
  const link = (href: string, text: string) => el('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text);
  const version = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev';
  const built = typeof __BUILD_DATE__ === 'string' ? __BUILD_DATE__ : '';
  body.append(
    el('h3', { class: 'help-h', id: 'about' }, 'About'),
    el('div', { class: 'about', id: 'about-box' },
      el('p', {}, el('b', {}, 'Voice City'), ' is a small low-poly 3D town in the browser. Walk, skate, cycle or drive around, meet people, talk to whoever is close by, and play games: Tag, Ludo, Tic-Tac-Toe, Connect Four, Snakes & Ladders, a city race, and a friendly shoot-out.'),
      el('p', {}, 'Made by ', el('b', {}, 'Vinay Ghate'), '.'),
      el('div', { class: 'actions' },
        link(ABOUT.repo, 'Source code on GitHub'),
        link(ABOUT.portfolio, 'Vinay\u2019s portfolio'),
        link(ABOUT.profile, 'GitHub profile')),
      el('p', { class: 'muted' }, 'Built with TypeScript, Three.js, WebSockets and WebRTC. No accounts and no tracking: your avatar and settings stay in this browser, voice goes straight between players, and chat and scores live in the server\u2019s memory only.'),
      el('p', { class: 'muted', id: 'about-version' }, `Version ${version}${built ? ` \u00b7 built ${built}` : ''}`)));
}

export const ABOUT = {
  repo: 'https://github.com/vinay-ghate/voice-city',
  portfolio: 'https://v1nay.is-a.dev',
  profile: 'https://github.com/vinay-ghate',
};






