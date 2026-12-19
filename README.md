# Voice City

A minimal low-poly 3D town in the browser. Everyone joins the same city, walks around, finds people, talks to nearby players with proximity voice, rides vehicles and plays small games.

- **Avatar**: a random avatar (age, gender, colors, clothes) on first visit. Change name, age, gender, hair and clothes any time. Saved in your browser.
- **Vehicles**: walk, skates, cycle, bike, car (keys 1 to 5). Vehicles and walkers bump into each other (with a thud) and cannot drive through one another.
- **Voice**: press the mic button or `M`. People within about 20 units hear you, quieter with distance. Mute anyone from the People panel.
- **Minimap**: shows nearby people. Top of the map is where the camera looks.
- **Games**: Tag, Ludo (classic board), Tic-Tac-Toe, Connect Four, Snakes & Ladders and a city Race with checkpoints. Open Games, create or join a lobby.
- **Combat**: pick a weapon (fists, pistol, SMG, shotgun, sniper, water blaster), each with its own damage, fire rate and range. Everyone has 100 health; at 0 you are knocked out and respawn at a random spot after 3 s, with a short spawn protection. Health slowly comes back after 6 s without being hit. Kills and knock-outs are kept for the visit (they reset when you close the page or the server restarts). With a gun out, an aim dot shows where your shot lands and locks onto anyone in your line of fire. The ring around the fountain is a safe zone. Kill feed, streaks and a scoreboard (Tab). All hits are decided by the server.
- **Fence**: a fence marks the edge of the city.
- **Chat**: a global chat for everyone in the city (press Enter). Recent messages are shown to people who join later.
- **Town**: shop signs with Indian names in English (Sharma Sweets, Iyer Cafe), windows and doors on every building, and animals (cows, dogs, cats, peacocks) that wander and call at random times. Everyone sees and hears the same animals.
- No NPCs. Only real people.

Controls: `W`/`S` or Up/Down move forward and back where your character faces, `A`/`D` or Left/Right turn it, and the camera swings back behind you. Drag the mouse (or one finger) to look around, wheel (or pinch) to zoom, `Q`/`E` rotate the camera, `1`-`5` pick a vehicle, `H` honks the horn (bell on a cycle, whistle on foot), `M` toggles the mic, `F` (or a tap on the scene, or the Fire button) fires, `6` `7` `8` `9` `0` `-` pick fists, pistol, SMG, shotgun, sniper and water blaster (`G` cycles), `Tab` shows scores, `Enter` opens chat. On phones the game plays full screen and sideways: a tap enters full screen and locks landscape, and holding the phone upright shows a "turn your phone sideways" screen (iPhone Safari cannot go full screen from a web page; use Share, then Add to Home Screen). The joystick under the left thumb moves (up/down) and turns (left/right); under the right thumb are Fire and round buttons for next weapon, vehicle and horn. Press `?` for help, controls and a switch that labels every button. In the help panel you can also switch to camera-relative movement (W goes where the screen looks).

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

More in [docs/TESTING.md](docs/TESTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/PROTOCOL.md](docs/PROTOCOL.md), [docs/ROADMAP.md](docs/ROADMAP.md).

## Agents

The `.kiro/` folder holds the agent team used to build this project: architect, team-lead, developer, tester, devops and docs-writer, plus skills for the PR flow, testing, Docker and docs.

## About

Made by [Vinay Ghate](https://github.com/vinay-ghate) ([portfolio](https://v1nay.is-a.dev)). The in-game Help panel (`?`) has an About section with these links and the version.

