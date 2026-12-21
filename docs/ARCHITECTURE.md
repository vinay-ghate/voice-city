# Architecture

Three npm workspaces. TypeScript everywhere, strict mode, one `tsconfig.json` at the root.

```
browser (packages/client)  <--- WebSocket /ws (JSON) --->  server (packages/server)
        \                                                       /
         `-------------- both import packages/shared ----------'
browser <--- WebRTC audio, peer to peer (server only relays the signalling) ---> browser
```

## Who decides what

| Thing | Decided by | Why |
|---|---|---|
| Own movement and position | the client, sent ~15 Hz; the server clamps it to the city | smooth controls without waiting for the network |
| Hits, damage, knock-outs, respawn, health regeneration, kill counts | the server (`hub.ts`, rules in `shared/combat.ts`) | no cheating from a modified browser |
| Game turns, dice, winners | the server (`games.ts`, rules in `shared/ludo.ts`, `tag.ts`, `boardgames.ts`) | same |
| Unique names | the server (`uniqueName`) | only it sees everyone |
| Practice bots: where they go, when they shoot, the level | the server (`hub.ts` runs `shared/bots.ts` each tick) | bots are ordinary players to every client, so no client code decides fights |
| Rooms: who is in which room, room codes | the server (`rooms.ts`) | a room is a separate copy of the city: players, chat, games, combat and voice stay inside it |
| The city, animals, animal calls | every client, from a fixed seed and the clock | nothing to send; everyone sees the same |
| Voice volume | each listener (`voiceGain` from distance) | audio never goes through the server |

## packages/shared/src

| File | Contents |
|---|---|
| `protocol.ts` | Every message type (`ClientMsg`, `ServerMsg`), `PlayerInfo`, `CombatInfo`, `GameView`, and `parseClientMsg`, the single place untrusted input is validated. |
| `avatar.ts` | Avatar model, muted palettes, random two-word names, `sanitizeAvatar`, `uniqueName`, height by age. |
| `vehicles.ts` | Walk, skates, cycle, bike, car: speed, acceleration, turning, radius, steering. |
| `world.ts` | City layout from a seed (roads, buildings, trees, fountain), collisions (`resolveCollisions`), spawn points, `buildingAt`. |
| `movement.ts` | `stepDrive` (W goes where the character faces), `stepMovement` (camera-relative), `collideWithPlayers`. |
| `interpolation.ts` | Smooths other players 110 ms behind real time. |
| `voice.ts` | `voiceGain`: full volume within 2 units, fades to 0 at 20. `VoiceMode`: `near` (public city, practice) or `room` (private rooms: everyone connected at full volume), `voiceModeFor`, `voiceGainIn`. |
| `ludo.ts`, `tag.ts`, `boardgames.ts` | Game rules: Ludo, Tag, Tic-Tac-Toe, Connect Four, Snakes & Ladders, Race. |
| `combat.ts` | Weapons (damage, rate, range, spread, fall-off), `resolveShot` (aim cone, range, walls), `regen`, safe zone, timings. |
| `town.ts` | Indian-style shop names and the window, door and sign layout per building. |
| `animals.ts` | Animals' paths and call times as functions of the clock. |
| `bots.ts` | Practice mode: `practiceLevel` (one level per 10 of your knock-outs, up to 10), `killsForNextLevel`, `practiceSpec` (bots out, speed, sight range, reaction time, aim error, fire rate, damage dealt (30% of normal at level 1, 66% at 10) and taken, weapons unlocked by level (fists and pistol, then SMG and water blaster, shotgun, sniper), side-stepping, backing off when hurt), `botThink` (one pure thinking step: roam the whole city, notice you within its sight range and line of sight, wait its reaction time, hunt until you are 1.5 x sight away, steer around buildings, keep weapon range, shoot only with line of sight), `botSpawn`. |
| `rooms.ts` | Room kinds (public, private, practice), 5-character codes (`makeRoomCode`, `normalizeRoomCode`), limits, `sanitizeRoomChoice`. |

## packages/server/src

| File | Contents |
|---|---|
| `index.ts` | Reads `PORT`, `HOST`, `CLIENT_DIST`, `ICE_SERVERS`, `VC_TEST_DICE`, `VC_PRACTICE_KILLS_PER_LEVEL` and starts the app. |
| `app.ts` | One HTTP server: static client files (path traversal blocked, SPA fallback, cache headers), `GET /health`, WebSocket `/ws` with ping/pong. Ticks every room 15 times a second. |
| `rooms.ts` | `Rooms`: one `Hub` per room. The public city always exists; private rooms are made on `create` and removed after 5 minutes empty (at most 300 rooms of 24 people). Practice rooms are one per player (at most 60) and go away with the player. `Session` routes one socket: its `join` picks the room (and later moves it), every other message goes to that room's hub. |
| `hub.ts` | All players in one room. Rate limit per connection (token bucket), join with a unique name and random spawn, state and snapshots (changed players every tick, everyone every 2 s), avatar changes, chat (history of 50, one message per 600 ms), horn, voice signalling relay, combat (shots, damage, knock-outs, respawn, regeneration). In a practice room it also runs the bots: `Conn`s with a `bot` memory and no socket, topped up to the level's count, thinking and moving 15 times a second; their damage dealt and taken is scaled by the level. |
| `games.ts` | `GameManager`: lobbies, start, turns and moves for every game, cleanup when players leave. |

Everything is in memory. Restarting the server disconnects everyone (clients reconnect automatically) and clears chat and scores.

## packages/client/src

| File | Contents |
|---|---|
| `main.ts` | Creates everything, handles server messages, runs the frame loop, defines the `window.__vc` test hook. |
| `net.ts` | WebSocket with reconnect and backoff. The address is relative to the page, so the app works under a sub-path. |
| `scene.ts` | Renderer, lights, ground, roads, instanced buildings and trees, fountain, fence, safe-zone ring; `ChaseCamera`. |
| `models.ts` | Low-poly avatars (merged geometry, one draw call per part), vehicles with wheels, weapons in the hand, name labels, health bars, poses (walk, sit, skate, knocked out); `PlayerModel`. |
| `remote.ts` | Other players: models, interpolation, combat state, respawn jumps. |
| `input.ts` | Keyboard, mouse drag, wheel, touch drag and pinch, floating on-screen joystick (`joyValue`: dead zone, full speed at 30% of the stick width). |
| `ui.ts` | `Hud` (static HUD in `index.html`, panels, toasts, hints) and the `el()` helper that builds DOM safely. |
| `editor.ts`, `profile.ts`, `settings.ts` | Avatar editor; profile and settings in `localStorage`. |
| `help.ts` | Help panel: settings, voice check, controls, button guide, About. |
| `people.ts`, `chat.ts`, `minimap.ts` | People list with mute and voice status, global chat, minimap. |
| `voice.ts`, `voicePlan.ts`, `audioCtx.ts` | Proximity voice over WebRTC: which peers to connect (`planPeers`), signalling, gain by distance, stuck-connection retry; one shared `AudioContext`. |
| `sounds.ts` | All sound effects, synthesised with Web Audio (no audio files). |
| `town.ts`, `animals.ts` | Windows, doors and nearest shop signs (and hiding them when the camera is inside a building); animal models and calls. |
| `games.ts`, `moreGames.ts`, `ludoBoard.ts`, `ludoSvg.ts` | Games panel and boards. |
| `combat.ts`, `bullets.ts` | Weapons, firing, aim dot, health HUD, kill feed, scoreboard, knock-out screen; pooled bullets, muzzle flashes and impact puffs. |
| `rooms.ts` | `RoomControl`: the room button, the Rooms panel (public, create, join with a code, invite link) and the `?room=CODE` page address; practice level on the button (`Practice L3`). |
| `screenGate.ts` | Phones: "Tap to play" (full screen and landscape lock) and the rotate screen. |
| `style.css`, `../index.html` | All styles (desktop, `body.touch`, short screens) and the static HUD markup. |

## Frame loop (client `main.ts`)

Each frame: read input, move (or stay down if knocked out), bump into other players, place models, update remotes,
animals, combat effects and the aim dot, send state (at most 15 Hz, only if changed), move the camera, hide the
building the camera is inside, render. Slower jobs run on timers inside the loop: minimap (15 fps), voice planning
(10 Hz), shop signs (2.5 Hz), people panel (1 Hz).

## Networking numbers

- State from clients: at most every 66 ms when moving, every 1 s when still.
- Snapshots from the server: 15 Hz, changed players only, full keyframe every 2 s. Rows are `[id, x, z, ry, vehicle, speed]`.
- Voice connects early (within 32 units) and drops late (beyond 40) so it is ready before people are in earshot (20).
- Limits: 8 KB per message, about 60 messages per second per connection.

## Deployment shape

One Docker image: the server serves the built client and the WebSocket on port 8080. In production it runs behind
Caddy (HTTPS, needed for the microphone) under the path `/voice-city/`. See `DEPLOY.md`.
