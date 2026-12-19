---
inclusion: fileMatch
fileMatchPattern: "packages/{server,shared}/**"
---
# Rules for the server and shared code

- Validate all input in `parseClientMsg` (`shared/src/protocol.ts`): exact types, ranges, lengths; return `null` otherwise.
- The hub (`server/src/hub.ts`) owns players and combat; `games.ts` owns games. Rate-limit anything a player can repeat.
- Rules are pure functions in `packages/shared` with unit tests; the server applies them, the client may predict with them.
- Time comes from the hub's injected `now()` so tests can control the clock (see `packages/server/test/combat.test.ts`).
- No database, no files: state is in memory. Document every new message in `docs/PROTOCOL.md` (a test checks this).
