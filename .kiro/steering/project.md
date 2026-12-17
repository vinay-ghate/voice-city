# Project rules
- Repo: https://github.com/vinay-ghate/voice-city. Work only inside this folder and that repo. No other outside access.
- Stack: TypeScript, npm workspaces (packages/client, packages/server, packages/shared), Vite, Three.js, ws, WebRTC, Vitest, Playwright.
- UI: minimalist, soft muted palette (sand, sage, slate, dusty blue), no neon, no harsh red. Buttons are clear and few.
- Performance: low-poly, instanced meshes, no per-frame allocations, 10-15 Hz network snapshots with interpolation.
- Persistence is browser-only (localStorage). The server is stateless.
- Every small step: own branch, push, PR, review, merge (auto-approve on). See skill git-pr-flow.
- No background NPC characters.
