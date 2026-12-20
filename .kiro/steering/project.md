# Project rules (always on)

Full guide: `AGENTS.md` at the repo root. Recipes: `docs/CONTRIBUTING.md` and `.kiro/skills/`.

- Repo: https://github.com/vinay-ghate/voice-city. Work only inside this folder and that repo unless the owner asks
  for more (for example the live server, see the `docker-deploy` skill).
- Stack: TypeScript (strict), npm workspaces `packages/shared`, `packages/server`, `packages/client`; Vite, Three.js,
  `ws`, WebRTC; Vitest and Playwright.
- The server decides anything that affects other players. Every client message is validated in `parseClientMsg`.
- Game and combat rules are pure functions in `packages/shared`, with unit tests.
- Player text is rendered as text (`el()` helper), never as HTML.
- UI: calm muted palette, few clear buttons with `data-hint`, works on phones (full screen, landscape, no overlaps).
- Performance: low-poly, instancing, pooled effects, no per-frame allocations, throttled side work.
- Persistence is browser-only; the server keeps state in memory. No NPC characters in shared rooms; server-run bots exist only in practice rooms (`shared/bots.ts`).
- Every change: own branch, tests that check the requirement, docs and in-game Help updated, full e2e run alone,
  merge with `git merge --no-ff`, CI green. Deploy only when the owner asks. See the `git-pr-flow` skill.
