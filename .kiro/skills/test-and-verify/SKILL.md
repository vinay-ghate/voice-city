---
name: test-and-verify
description: Write and run unit and browser tests for a change, and prove each requirement with its own assertions.
---
# Testing a change

## What to write

- **Unit tests (Vitest)** for every rule or calculation: `packages/<package>/test/<area>.test.ts`. Pure functions in
  `packages/shared` are the easiest place to test logic. Server behaviour: drive `Hub` with fake connections and a
  controllable clock (copy the `setup()` helper from `packages/server/test/combat.test.ts`).
- **Browser tests (Playwright)** for every requirement a player can see: `e2e/<area>.spec.ts`. Use several browser
  contexts for multiplayer. Each test checks the requirement's own values: damage numbers, names, positions, counts,
  visible text, link targets.
- Add a row to `docs/TESTING.md` mapping the requirement to its tests.

## How to run

```bash
npm run typecheck
npm test                                   # unit tests, seconds
npm run build                              # e2e tests serve packages/client/dist
npx playwright test e2e/<area>.spec.ts     # focused
npm run e2e                                # everything, about 10 minutes, alone on port 8123
```

On Windows a stray server or browser from an interrupted run keeps port 8123 busy. Before a run, find and stop only
your own leftover processes (command lines containing `playwright` or `packages/server/src/index.ts`).

## Making tests reliable

- No fixed sleeps before assertions. Use `expect.poll(() => page.evaluate(...))`, `page.waitForFunction`, or record per
  frame inside the page. A test that passes alone and fails in the full run is timing-dependent: fix the wait.
- Run a new or changed e2e test three times in a row before merging; it must pass every time.
- Phones: `fakeScreen` and `passGate` from `e2e/phone.ts`. Landscape devices (`Pixel 7 landscape`, `iPhone SE landscape`).
- Live site smoke test after a deploy: `LIVE_URL=https://v1nay.duckdns.org/voice-city/ npx playwright test e2e/live.spec.ts`.
- Look at the screenshots the tests write to `test-results/` when the change is visual.
