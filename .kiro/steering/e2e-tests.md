---
inclusion: fileMatch
fileMatchPattern: "e2e/**"
---
# Rules for browser (e2e) tests

- Run the suite alone: tests share one server on port 8123. Build the client first (`npm run build`).
- Never assert after a fixed sleep. Wait for the condition with `expect.poll` or `page.waitForFunction`, or record
  values per frame inside the page (`requestAnimationFrame`). Headless 3D rendering is slow and CI is slower.
- Read state through the `window.__vc` hook from `packages/client/src/main.ts`; add to it when a test needs more.
- Seed the profile via `addInitScript` and `vc.profile.v1`; wait for `__vc.online && __vc.id` before acting.
- Unlock audio with `page.keyboard.press('Shift')`. A click on the scene fires a shot.
- Phones: `fakeScreen(page)` before `goto`, `passGate(page)` after (from `e2e/phone.ts`). Phones play in landscape.
- Chat history persists across tests in one run: tag messages with a unique string.
- Two players need each other's positions before shooting: poll `__vc.players()` until they see each other, and wait
  out the 2.5 s spawn protection.
- Assert the requirement's own values (damage numbers, names, positions, counts), and add a row to `docs/TESTING.md`.
