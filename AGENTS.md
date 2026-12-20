# AGENTS.md: how to work on Voice City

This file is for AI assistants and new developers. Read it first, then the doc for the area you touch.
Kiro users: the same rules are loaded automatically from `.kiro/steering/`, and step-by-step recipes live in `.kiro/skills/`.

## What this is

A small low-poly 3D town in the browser. Everyone joins one shared city, walks or drives around, talks to nearby
people with proximity voice, chats, and plays games: Tag, Ludo, Tic-Tac-Toe, Connect Four, Snakes & Ladders, a city
race, and a shoot-out with six weapons. Everyone starts in the public city; Rooms adds private rooms joined by a 5-letter code, and a practice room where server-run bots hunt you and get harder every 10 knock-outs. Voice is proximity-based in the public city and room-wide in private rooms. No accounts: the profile lives in the browser's `localStorage`.

Live: https://v1nay.duckdns.org/voice-city/ (owner's Oracle Cloud VM, Docker behind Caddy). Repo: https://github.com/vinay-ghate/voice-city

## Map

| Path | What is there |
|---|---|
| `packages/shared/src` | Pure TypeScript used by both sides: protocol and validation, avatar, vehicles, city layout and collisions, movement, interpolation, voice gain, every game's rules, combat rules, town names and facades, animals. **Put logic here when both sides need it, and unit test it.** |
| `packages/server/src` | Node server. `app.ts` (HTTP static files, `/health`, WebSocket `/ws`), `hub.ts` (players, snapshots, chat, horn, voice signalling relay, combat), `games.ts` (game lobbies and turns), `index.ts` (environment variables). |
| `packages/client/src` | Browser app (Vite + Three.js). `main.ts` wires everything and runs the frame loop; one module per feature (see `docs/ARCHITECTURE.md`). |
| `packages/*/test` | Vitest unit tests. |
| `e2e/` | Playwright browser tests with real browser contexts. `e2e/phone.ts` has phone helpers. |
| `docs/` | `ARCHITECTURE.md`, `PROTOCOL.md`, `TESTING.md`, `DEPLOY.md`, `CONTRIBUTING.md` (recipes), `ROADMAP.md`. |
| `.kiro/` | Kiro agents, skills (recipes) and steering (always-on rules). |

## Commands

```bash
npm install
npm run typecheck          # tsc, whole repo
npm test                   # Vitest unit tests (fast, run often)
npm run build              # builds packages/client/dist (the e2e tests and Docker image serve this)
npm run e2e                # Playwright; starts the server on port 8123 itself. Build first.
npm run dev:server         # server with reload on :8080
npm run dev:client         # Vite dev server on :5173 (proxies /ws to :8080)
docker compose up --build  # production-like run on :8080
LIVE_URL=https://v1nay.duckdns.org/voice-city/ npx playwright test e2e/live.spec.ts   # smoke test the live site
```

Server environment: `PORT`, `HOST`, `CLIENT_DIST` (folder with the built client), `ICE_SERVERS` (JSON list of STUN/TURN
servers for voice), `VC_TEST_DICE` (tests only: fixed dice sequence), `VC_PRACTICE_KILLS_PER_LEVEL` (tests only: knock-outs per practice level, 1 in e2e instead of 10).

## Rules that keep this project healthy

1. **The server decides.** Anything that affects other players (hits, damage, kills, game turns, dice, names) is
   decided in `packages/server`. Clients only send intentions. Validate every client message in
   `parseClientMsg` (`packages/shared/src/protocol.ts`): unknown or malformed messages return `null` and are dropped.
2. **Shared rules are pure and tested.** Game and combat rules live in `packages/shared` as pure functions with unit
   tests. The server and client both import them (the client uses them to predict and draw).
3. **Render text as text.** Never put player input into `innerHTML`. Use the `el()` helper in `ui.ts`, which sets
   text content. Chat and names are shown as plain text (there is a test for this).
4. **Keep the frame loop cheap.** Low-poly, instanced meshes, pooled objects (see `bullets.ts`), no allocations per
   frame in hot paths, throttle work that does not need 60 fps (minimap 15 fps, voice 10 Hz, signs 2.5 Hz).
5. **Calm, minimal UI.** Muted palette (sand, sage, slate, dusty blue, soft rose); no neon, no harsh red. Few,
   clearly labelled buttons. Every new button gets a `data-hint` (shown by Help, "label every button"), a place in
   the touch layout, and must not overlap anything on phones (`e2e/mobile.spec.ts` checks this).
6. **Phones play full screen and sideways.** `screenGate.ts` shows "Tap to play" and a rotate screen. Phone tests
   must use `fakeScreen` and `passGate` from `e2e/phone.ts`.
7. **Browser-only persistence.** Profile, settings and chosen weapon are in `localStorage`; the server keeps everything
   in memory (chat history, scores). Kills and deaths reset when the page closes or the server restarts, by design.
8. **The `window.__vc` test hook** (end of `main.ts`) exposes state for e2e tests. When you add a feature, expose what
   a test needs to check it there.
9. **Every change ships with tests and docs.** Unit test the logic, add or extend an e2e test that checks the
   requirement itself (its own values, not just "no crash"), and update `README.md` / `docs/` / the in-game Help
   (`help.ts`) when behaviour or controls change. `docs/TESTING.md` maps requirements to tests.

## Workflow

Small steps, one branch each. See `.kiro/skills/git-pr-flow/SKILL.md` for the exact commands.

1. `git switch main && git pull`, then `git switch -c feat/<name>` (or `fix/`, `docs/`, `test/`, `chore/`).
2. Change code. Run `npm run typecheck`, `npm test`, `npm run build`, then the e2e tests that cover the area.
3. Before merging, run the **whole** e2e suite once, **alone** (nothing else using port 8123).
4. Commit, push the branch, merge into `main` with `git merge --no-ff`, push `main`. GitHub CI runs everything.
5. Deploy only after CI is green, and only when the owner wants the live site updated (`.kiro/skills/docker-deploy`).

## Pitfalls we hit (read before you start)

- **Two e2e runs at once break each other.** They share the test server on port 8123. Stop stray `node` /
  `playwright` processes before a run. Two AI sessions in the same folder also share one git working tree: use
  `git worktree add ../voice-city-2 -b <branch>` for parallel work.
- **Headless browsers render the 3D scene slowly** (software GL). Never assert after a fixed sleep. Wait for the
  condition (`expect.poll`, `waitForFunction`), or sample per frame inside the page. Slow CI machines exposed
  every fixed wait we had.
- **A click on the scene fires a shot.** To unlock audio in a test, use `page.keyboard.press('Shift')`, not a click.
- **Chat history survives between tests** within one server run. Tag test messages with a unique string.
- **Ludo dice are fixed in tests** via `VC_TEST_DICE` in `playwright.config.ts`.
- **Number-like object keys are reordered by JavaScript** (`{ '6': .., '0': .. }` lists `'0'` first).
- **Windows / PowerShell editing:** inside double-quoted strings `$` and backticks are interpolated, which silently
  breaks TypeScript template literals. Use single-quoted here-strings (`@' ... '@`) for code, or a file-writing tool.
  Files may have CRLF line endings, so multi-line search-and-replace can miss: normalise or check that each edit
  applied (count matches). Write non-ASCII text as `\u` escapes in TypeScript.
- **GitHub API without a token allows 60 requests an hour.** Poll CI status sparingly (every minute or two).
- **The GitHub MCP `create_pull_request` tool may open an interactive form** that needs a human click. If so, merge
  locally as described in the workflow skill.
- **`.kiro/agents/*.json` contain a `kiroUpgrade` block** written by Kiro. Keep it when editing an agent.
