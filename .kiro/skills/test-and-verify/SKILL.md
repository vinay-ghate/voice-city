---
name: test-and-verify
description: Run and write tests for each piece before it is merged.
---
Run npm test (Vitest) and npm run build before every PR. Add a unit test per new module. For multiplayer or voice behavior add a Playwright test with two browser contexts. State which requirement each test covers in docs/TESTING.md.
