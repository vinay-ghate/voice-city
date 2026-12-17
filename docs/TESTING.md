# Testing

| Layer | Tool | Where | What it proves |
|---|---|---|---|
| Unit | Vitest | `packages/*/test` | protocol validation, avatar rules, city and collisions, movement per vehicle, interpolation, Ludo and Tag rules, hub and game manager, voice peer planning, Ludo board mapping, profile storage |
| Server integration | Vitest + `ws` | `packages/server/test/app.test.ts` | real HTTP and WebSocket: health, two clients share a city, malformed frames, static serving, path traversal blocked |
| End to end | Playwright (Chromium, fake mic) | `e2e/` | the requirements below, with two or three real browser contexts |

## Requirement coverage

| Requirement | Test |
|---|---|
| Random avatar with age and gender, saved in the browser | `e2e/avatar.spec.ts` first visit, reload |
| Change name, age, gender, clothes; persists | `e2e/avatar.spec.ts` edit test |
| Vehicles with different speeds; choice remembered | `e2e/avatar.spec.ts` vehicles; `shared/test/world.test.ts` |
| Buildings block movement | `e2e/avatar.spec.ts`; `shared/test/world.test.ts` |
| Everyone joins the same city, can see each other | `e2e/multiplayer.spec.ts` |
| Players find each other by moving; movement, vehicle and renames sync | `e2e/multiplayer.spec.ts` |
| Minimap shows nearby people only | `e2e/multiplayer.spec.ts`, `client/test/minimap.test.ts` |
| Voice only for nearby people, quieter with distance, mic on/off | `e2e/voice.spec.ts` |
| Mute a person | `e2e/voice.spec.ts` |
| Tag, Ludo lobbies and play | `e2e/games.spec.ts`, `shared/test/games.test.ts`, `server/test/hub.test.ts` |

## Running

```bash
npm test
npm run build
npm run e2e          # starts the server on port 8123 and serves packages/client/dist
```

Headless Chromium renders with a software GL driver, so the page runs at a low frame rate. Tests therefore wait for conditions (speed reached, state received) instead of fixed times. Screenshots land in `test-results/`.

## Not covered

- Real microphones and speakers (the e2e tests use Chrome's fake audio device and check received audio bytes and gain values).
- Voice across NAT. This needs a TURN server, set through `ICE_SERVERS` (see DEPLOY.md).
- Load testing with many players.
