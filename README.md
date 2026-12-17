# Voice City

A minimal low-poly 3D town in the browser. Everyone joins the same city, walks around, finds people, talks to nearby players with proximity voice, rides vehicles and plays small games.

- **Avatar**: a random avatar (age, gender, colors, clothes) on first visit. Change name, age, gender, hair and clothes any time. Saved in your browser.
- **Vehicles**: walk, skates, cycle, bike, car (keys 1 to 5).
- **Voice**: press the mic button or `M`. People within about 20 units hear you, quieter with distance. Mute anyone from the People panel.
- **Minimap**: shows nearby people. Top of the map is where the camera looks.
- **Games**: Tag and Ludo (2 to 4 players). Open Games, create or join a lobby.
- No NPCs. Only real people.

Controls: `WASD` or arrows to move, drag the mouse to turn the camera, wheel to zoom, `Q`/`E` to rotate the camera. On touch screens use the on-screen stick.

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
