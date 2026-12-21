# Voice City

A minimal low-poly 3D town in the browser. Everyone joins the same city, walks around, finds people, talks to nearby players with proximity voice, rides vehicles and plays small games.

- **Avatar**: a random avatar (age, gender, colors, clothes) on first visit. Change name, age, gender, hair and clothes any time. Saved in your browser.
- **Vehicles**: walk, skates, cycle, bike, car (keys 1 to 5). Vehicles and walkers bump into each other (with a thud) and cannot drive through one another.
- **Voice**: press the mic button or `M`. People within about 20 units hear you, quieter with distance. Mute anyone from the People panel.
- **Minimap**: shows nearby people. Top of the map is where the camera looks.
- **Rooms**: everyone starts in the public city. The room button (bottom left, shows `Public`) opens Rooms: create a private room and share its 5-letter code or invite link (`?room=K7QM2`), join a room by code, or go back to the public city. Players, chat, games, fights and voice stay inside a room. In a private room everyone hears everyone at full volume, wherever they stand; in the public city (and practice) voice is proximity only, quieter with distance.
- **Practice**: Rooms, then Practice with bots, gives you a room of your own where bots roam the whole city. A bot that spots you nearby (30 m at level 1, 55 m at level 10) takes a moment to react (1.5 s, down to 0.4 s) and then fights; get far enough away and it goes back to roaming. Every 10 bots you knock out the level goes up (to 10): more bots, faster, better aim, harder to knock out, and better guns (fists and pistol at first, then SMG and water blaster from level 3, shotgun from 5, sniper from 7). Bot bullets are weak: 30% of normal damage at level 1, at most 66% at level 10. The ring around the fountain is safe. The room button shows the level (`Practice L3`).
- **Games**: Tag, Ludo (classic board), Tic-Tac-Toe, Connect Four, Snakes & Ladders and a city Race with checkpoints. Open Games, create or join a lobby.
- **Combat**: pick a weapon (fists, pistol, SMG, shotgun, sniper, water blaster), each with its own damage, fire rate and range. Everyone has 100 health; at 0 you are knocked out and respawn at a random spot after 3 s, with a short spawn protection. Health slowly comes back after 6 s without being hit. Kills and knock-outs are kept for the visit (they reset when you close the page or the server restarts). With a gun out, an aim dot shows where your shot lands and locks onto anyone in your line of fire. The ring around the fountain is a safe zone. Kill feed, streaks and a scoreboard (Tab). All hits are decided by the server.
- **Fence**: a fence marks the edge of the city.
- **Chat**: a global chat for everyone in the city (press Enter). Recent messages are shown to people who join later.
- **Town**: shop signs with Indian names in English (Sharma Sweets, Iyer Cafe), windows and doors on every building, and animals (cows, dogs, cats, peacocks) that wander and call at random times. Everyone sees and hears the same animals.
- No NPCs. Only real people.

Controls: `W`/`S` or Up/Down move forward and back where your character faces, `A`/`D` or Left/Right turn it, and the camera swings back behind you. Drag the mouse (or one finger) to look around, wheel (or pinch) to zoom, `Q`/`E` rotate the camera, `1`-`5` pick a vehicle, `H` honks the horn (bell on a cycle, whistle on foot), `M` toggles the mic, `F` (or a tap on the scene, or the Fire button) fires, `6` `7` `8` `9` `0` `-` pick fists, pistol, SMG, shotgun, sniper and water blaster (`G` cycles), `Tab` shows scores, `Enter` opens chat. On phones the game plays full screen and sideways: a tap enters full screen and locks landscape, and holding the phone upright shows a "turn your phone sideways" screen (iPhone Safari cannot go full screen from a web page; use Share, then Add to Home Screen). The joystick appears wherever your left thumb touches the lower left of the screen, and moves (up/down) and turns (left/right) with a short thumb movement; under the right thumb are Fire and round buttons for next weapon, vehicle and horn. Press `?` for help, controls and a switch that labels every button. In the help panel you can also switch to camera-relative movement (W goes where the screen looks).

## Run it

```bash
npm install
npm run build          # builds the client into packages/client/dist
CLIENT_DIST=packages/client/dist npm start     # http://localhost:8080
```

PowerShell: `$env:CLIENT_DIST='packages/client/dist'; npm start`

Development with hot reload: `npm run dev:server` in one terminal and `npm run dev:client` in another, then open http://localhost:5173.

Browsers only allow the microphone on `https://` or `localhost`. For a VM, put HTTPS in front (see [docs/DEPLOY.md](docs/DEPLOY.md)).

## Docker

```bash
docker compose up --build -d     # http://localhost:8080
```

## Test

```bash
npm run typecheck
npm test               # unit tests (Vitest)
npm run build && npm run e2e    # browser tests (Playwright, needs: npx playwright install chromium)
```

More in [AGENTS.md](AGENTS.md), [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md), [docs/TESTING.md](docs/TESTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PROTOCOL.md](docs/PROTOCOL.md), [docs/ROADMAP.md](docs/ROADMAP.md).

## Working on this repo (people and AI assistants)

Start with [AGENTS.md](AGENTS.md): map of the code, commands, rules, workflow and the pitfalls we already hit.
Recipes for common changes (new message, game, weapon, vehicle, button, setting) are in
[docs/CONTRIBUTING.md](docs/CONTRIBUTING.md).

Kiro users get the same guidance automatically: `.kiro/steering/` (always-on rules, plus client, server and e2e rules
that load when you touch those files), `.kiro/skills/` (add-feature, git-pr-flow, test-and-verify, debug-e2e,
write-docs, docker-deploy) and `.kiro/agents/` (architect, team-lead, developer, tester, reviewer, devops, docs-writer).
`packages/shared/test/docs.test.ts` fails when the docs drift from the code.
## About

Made by [Vinay Ghate](https://github.com/vinay-ghate) ([portfolio](https://v1nay.is-a.dev)). The in-game Help panel (`?`) has an About section with these links and the version.


