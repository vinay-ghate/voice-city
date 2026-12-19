---
name: add-feature
description: Plan, build, test, document and ship a new feature in Voice City end to end.
---
# Adding a feature

1. **Understand the ask.** Restate it in one or two sentences, list the requirements a test can check, and note
   choices you are making (keys, colours, numbers). If something is ambiguous or changes how the game feels for
   everyone (combat rules, controls, layout), state your reading and pick the least surprising option.
2. **Find the place.** `AGENTS.md` (map) and `docs/ARCHITECTURE.md` (who decides what). Logic both sides need goes
   in `packages/shared`; anything that affects other players is decided by the server.
3. **Branch** (`git-pr-flow` skill) and follow the matching recipe in `docs/CONTRIBUTING.md` (new message, game,
   weapon, vehicle, button, setting, sound).
4. **Build in small verified steps:** shared rules and unit tests first, then server handling and hub tests, then the
   client, then browser tests. Run `npm run typecheck` and `npm test` after each step.
5. **Phones too.** New controls need a touch position, must not overlap (the mobile overlap test), and must work in
   landscape behind the full-screen gate.
6. **Test hook.** Expose on `window.__vc` whatever the browser test needs to read.
7. **Docs** (`write-docs` skill): README, Help (`help.ts`), PROTOCOL, ARCHITECTURE, TESTING, ROADMAP as needed.
8. **Verify:** focused e2e three times, then the whole suite once alone; look at the screenshots for visual changes.
9. **Ship:** merge, wait for CI, deploy only if the owner wants it (`docker-deploy`), run the live smoke test.
10. **Report:** what changed for the player, what was tested and how, anything not verified (for example real phones,
    real microphones), and how to roll back.
