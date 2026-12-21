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
| Practice mode: bots spawn away from you and roam the city; one that spots you nearby chases you and shoots after its reaction delay; guns unlock by level (fists and pistol first); stay out of the safe zone and never shoot each other; the level rises every 10 knock-outs (not with time) with more, faster, sharper and tougher bots; bot bullets do 30-66% damage; bots can be knocked out and respawn; one practice room per player, gone when you leave | `e2e/practice.spec.ts` (one knock-out per level via `VC_PRACTICE_KILLS_PER_LEVEL`), `server/test/practice.test.ts`, `shared/test/bots.test.ts` |
| Rooms: public city for all; create a private room with a code; join by code or invite link; only that room sees you, its chat stays inside; wrong code, full room, empty rooms removed | `e2e/rooms.spec.ts`, `server/test/rooms.test.ts`, `shared/test/rooms.test.ts` |
| Players find each other by moving; movement, vehicle and renames sync | `e2e/multiplayer.spec.ts` |
| Minimap shows nearby people only | `e2e/multiplayer.spec.ts`, `client/test/minimap.test.ts` |
| Voice only for nearby people, quieter with distance, mic on/off | `e2e/voice.spec.ts` |
| Phones: floating joystick appears under the left thumb, full speed after about 40 px, returns when lifted | `e2e/touch.spec.ts`, `client/test/joystick.test.ts` |
| Mute a person | `e2e/voice.spec.ts` |
| Private rooms: everyone hears everyone at full volume at any distance; public city stays proximity | `e2e/voice.spec.ts` (private room test), `client/test/voice.test.ts`, `shared/test/voice.test.ts` |
| Tag, Ludo lobbies and play | `e2e/games.spec.ts`, `shared/test/games.test.ts`, `server/test/hub.test.ts` |
| Tic-Tac-Toe, Connect Four, Snakes & Ladders, Race | `e2e/boardgames.spec.ts`, `shared/test/boardgames.test.ts` |
| Vehicles bump into players and cannot overlap | `e2e/collisions-names.spec.ts`, `shared/test/collisions-names.test.ts` |
| Random two-word names; duplicate names get a number | `e2e/collisions-names.spec.ts`, `shared/test/collisions-names.test.ts`, `server/test/hub.test.ts` |
| W/A/S/D follow the character, camera swings back, camera-relative style is a setting | `e2e/controls.spec.ts`, `shared/test/drive.test.ts`, `client/test/settings.test.ts` |
| Windows, door, roof hide with a building when the camera is inside | `e2e/controls.spec.ts`, `shared/test/drive.test.ts` (`buildingAt`) |
| Horn: nearby players hear it, rate limited | `e2e/controls.spec.ts`, `server/test/horn.test.ts` |
| Help panel and button labels | `e2e/controls.spec.ts` |
| Weapons list, different damage, firing (F, button, tap) | `e2e/combat.spec.ts`, `shared/test/combat.test.ts`, `server/test/combat.test.ts` |
| Health, knock-out, respawn at a random point, kill counts kept after dying, reset on reload | `e2e/combat.spec.ts`, `server/test/combat.test.ts` |
| Health regeneration, safe zone, spawn protection, walls block shots | `e2e/combat.spec.ts`, `server/test/combat.test.ts` |
| Fence at the city edge, gun points forward | `e2e/combat.spec.ts`, `client/test/weapons-model.test.ts` |
| Bullets fly and vanish, shotgun spray, no aim line, weapon keys 6-0 and minus | `e2e/combat.spec.ts`, `client/test/bullets.test.ts` |
| Phone layout (landscape, normal and small phones): no overlapping or off-screen controls, thumb buttons, hold Fire, bottom-sheet panels | `e2e/mobile.spec.ts` |
| Aim dot locks onto a target, hides with fists and in the safe zone; skaters glide instead of walking | `e2e/combat.spec.ts`, `client/test/weapons-model.test.ts` |
| Phones: tap to go full screen and lock landscape, rotate screen when upright, iPhone fallback, app manifest | `e2e/fullscreen.spec.ts`, `client/test/screenGate.test.ts` (browsers cannot really go full screen in headless tests, so the tests stand in for requestFullscreen and orientation.lock and check the game calls them) |
| Docs match the code (file paths exist, every module and protocol message documented, skills and agents valid) | `shared/test/docs.test.ts` |
| Vehicles have wheels | `client/test/vehicles.test.ts` |
| Android: one-finger camera, pinch zoom, joystick | `e2e/touch.spec.ts` (Pixel 7 emulation, real touch events) |
| Voice connects before you are in earshot, low-latency playback | `e2e/voice.spec.ts` |
| Indian-named shop signs, windows, doors | `e2e/town-detail.spec.ts`, `shared/test/town.test.ts` |
| Animals roam and call | `e2e/town-detail.spec.ts`, `shared/test/town.test.ts` |
| Global chat, history, plain-text rendering, rate limit | `e2e/chat.spec.ts`, `server/test/chat.test.ts` |

## Running

```bash
npm test
npm run build
npm run e2e          # starts the server on port 8123 and serves packages/client/dist
```

Run the suite on its own: the tests share one server on port 8123, so two runs at the same time disturb each other. The server's Ludo dice follow a fixed sequence in tests (`VC_TEST_DICE`).

Headless Chromium renders with a software GL driver, so the page runs at a low frame rate. Tests therefore wait for conditions (speed reached, state received) instead of fixed times. Screenshots land in `test-results/`.

## Not covered

- Real microphones and speakers (the e2e tests use Chrome's fake audio device and check received audio bytes and gain values).
- Voice across NAT. This needs a TURN server, set through `ICE_SERVERS` (see DEPLOY.md).
- Load testing with many players.








