---
name: write-docs
description: Keep README, docs/, the in-game Help and AGENTS.md accurate in the same change as the code.
---
# Keeping docs accurate

Update in the same branch as the code:

| Changed | Update |
|---|---|
| Player-facing feature, control or button | `README.md` (features, controls) and `packages/client/src/help.ts` (`KEYS`, `BUTTONS`) |
| Client or server message | `docs/PROTOCOL.md` (a unit test fails if a message type is missing) |
| New module, or responsibility moved | `docs/ARCHITECTURE.md` tables, and `AGENTS.md` map if it is a new area |
| New test | a row in `docs/TESTING.md` |
| Deploy, environment variable, port | `docs/DEPLOY.md`, `AGENTS.md` (Commands) |
| A new trap you hit | `AGENTS.md`, "Pitfalls we hit" |
| A new kind of change people will repeat | a recipe in `docs/CONTRIBUTING.md` |
| Finished or planned work | `docs/ROADMAP.md` |

Style: short sections, plain words, commands that work as written, real numbers (ranges, timings) taken from the code.
After editing, run `npm test`: `packages/shared/test/docs.test.ts` checks that files named in the docs exist and that
every protocol message is documented.
