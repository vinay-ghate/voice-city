# Contributing: how to change Voice City

Read `AGENTS.md` first (rules and pitfalls). This file has recipes for the common changes. Each recipe ends with the
tests and docs it needs; a change is not done until those exist and pass.

## Conventions

- TypeScript strict. Small modules, one feature per client file. Shared logic in `packages/shared`, pure and tested.
- Commit messages: `feat:`, `fix:`, `perf:`, `test:`, `docs:`, `chore:` plus a short summary of what changed for the player.
- Branch names: `feat/<thing>`, `fix/<thing>`, `docs/<thing>`, `test/<thing>`.
- Comments explain why, not what. Names over comments.
- UI text is plain and short. Colours come from the muted palette in `style.css` (`--sage`, `--blue`, `--sand`, `--ink`, `--muted`, soft rose `#c79a8f`).
- No new runtime dependencies without a good reason; the client bundle is already 480 KB (mostly Three.js).

## Recipe: a new message between client and server

1. `packages/shared/src/protocol.ts`: add the variant to `ClientMsg` and/or `ServerMsg`.
2. Validate it in `parseClientMsg`: check every field's type and range, return `null` for anything else.
3. Server: handle it in `Hub.handle` (`packages/server/src/hub.ts`). Rate-limit anything a player can spam (see the
   `lastChat` / `lastHorn` pattern). Use `this.broadcast(...)` or `conn.send(...)`.
4. Client: handle the server message in `onMsg` in `main.ts`, or in the feature module (`combat.handle` is an example
   of a module that claims its own messages).
5. Tests: a protocol test (valid and junk input) and a hub test with fake connections (`packages/server/test/*.test.ts`
   show the `setup()` / `mk()` pattern with a controllable clock). Document the message in `docs/PROTOCOL.md`.

## Recipe: a new game

1. Rules as pure functions in `packages/shared/src` (state in, new state out, throw on illegal moves). Unit tests for
   every rule, win, draw and edge case.
2. Add the kind to `GameKind`, `GAME_KINDS`, `GAME_MAX`, `GAME_MIN` and, if it needs a new action, `GameAction` and
   `sanitizeAction` in `protocol.ts`.
3. Server: create the state in `GameManager.handle` (`'start'`), apply actions, end the game, handle players leaving
   in `leave`. Live games that need positions run in `tick` (see Tag and Race).
4. Client: label in `LABEL` (`games.ts`), a renderer (see `moreGames.ts`), and the HUD chip text in `gameChip`.
5. Tests: unit tests for rules, a hub/manager test for turns, and an e2e test that plays it with two browsers
   (`e2e/boardgames.spec.ts`).

## Recipe: a new weapon

1. Add it to `WeaponKind` and `WEAPONS` in `shared/combat.ts` (damage, rate in ms, range, spread, fall-off, auto, colour).
2. Client: gun model in `weaponGeometry` (`models.ts`), bullet speed and pellets in `bullets.ts`, a shot sound in
   `playShot` (`sounds.ts`), and a key in `WEAPON_KEYS` (`combat.ts`).
3. Tests: `shared/test/combat.test.ts` (damage and trade-offs), `client/test/bullets.test.ts`, the weapons list e2e
   test, and update `README.md` and `help.ts`.

## Recipe: a new vehicle

1. `shared/vehicles.ts`: add it to `VehicleKind` and `VEHICLES` (speed, acceleration, turning, radius, steer).
2. `models.ts`: build it in `buildVehicle` (add wheels to the group), choose a pose.
3. Keys 1 to 5 are taken; decide a key with the owner. Horn sound in `playHorn`.
4. Tests: `shared/test/world.test.ts` and `drive.test.ts` (speed order), `client/test/vehicles.test.ts` (wheels).

## Recipe: a new button or HUD element

1. Markup in `packages/client/index.html`, style in `style.css`, behaviour in the feature module.
2. Give buttons a `data-hint` (shown when Help, "label every button" is on) and an `aria-label` if the text is short.
3. Touch layout: add a `body.touch ...` rule (and check the `@media (max-height: 380px)` block for small phones).
   Add the selector to `controls()` in `e2e/mobile.spec.ts` so the overlap test covers it.
4. Explain it in `help.ts` (`BUTTONS` or `KEYS`) and `README.md`.

## Recipe: a new setting

1. `client/src/settings.ts`: add the field, its default and validation in `sanitizeSettings`.
2. A control in the Settings part of `renderHelp` (`help.ts`), applied in `applySettings` (`main.ts`).
3. Tests: `client/test/settings.test.ts` and an e2e test that it changes behaviour and survives a reload.

## Recipe: sounds and effects

- Sounds are synthesised in `sounds.ts` with `tone()` and `noise()`. Scale volume by distance for sounds from other
  players (see `onHorn` and the `shot` handler). Count played sounds in a test hook so e2e tests can check them.
- Visual effects are pooled (`bullets.ts`): create the meshes once, show and hide them, never allocate per shot.

## Writing tests

- Unit tests: Vitest, Node. Client modules that touch `document` need a small stand-in (see
  `client/test/weapons-model.test.ts`).
- E2E tests: Playwright, Chromium with fake media devices. Helpers you will reuse:
  - a `player(browser, name)` helper that seeds `vc.profile.v1` in `localStorage` and waits for `__vc.online`;
  - `expect.poll(() => page.evaluate(() => window.__vc...))` instead of sleeps;
  - `fakeScreen(page)` and `passGate(page)` from `e2e/phone.ts` for phones;
  - teleport with a heading: `__vc.teleport(x, z, ry)`; aim with `__vc.setYaw(yaw)`.
- Check the requirement itself: values, text, positions, counts. "It did not crash" is not a test.
- Add a row to `docs/TESTING.md` that maps the requirement to its tests.
- `packages/shared/test/docs.test.ts` keeps the docs honest: it fails if a documented file is missing or a protocol
  message is not documented.
