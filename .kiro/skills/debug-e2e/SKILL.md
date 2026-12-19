---
name: debug-e2e
description: Find out why a Playwright test fails, locally or in CI, and fix the cause instead of the symptom.
---
# Debugging a failing browser test

1. **Read the actual error.** Locally: run the single test and look past the summary for `Error:`, `Expected`,
   `Received` and the line. CI: read the annotations of the failing job's check run (GitHub API
   `check-runs/<job id>/annotations`); Playwright's `github` reporter puts the error there.
2. **Alone or in the suite?** Run the test alone three times. Passes alone but fails in the full run means timing or
   shared state, not the feature:
   - timing: a fixed sleep or a check made before the other browser received an update. Replace it with a wait for
     the condition (`expect.poll`, `waitForFunction`) or sample per frame inside the page;
   - shared state: chat history, game ids, scores or a leftover server from another run (port 8123).
3. **Probe the page.** Write a temporary spec that collects values from `window.__vc` and writes them to
   `test-results/<name>.json` (console output from the page is easy to lose), run it, read the file, delete the spec.
4. **Is it a real bug?** Reproduce in the smallest setting (unit test if the logic is in `packages/shared`). Several
   real bugs were found this way: a tap on F that never fired, a safe-zone warning suppressed on fresh pages, guns
   pointing up, the answering side of a voice call never sending audio.
5. **Fix, then prove it:** the failing test passes three times alone, and the whole suite passes once.
6. **Write down new traps** in `AGENTS.md` under "Pitfalls we hit".
