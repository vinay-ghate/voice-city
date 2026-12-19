---
name: git-pr-flow
description: Branch, commit, push, merge and verify CI for each small step in this repo.
---
# Git flow for Voice City

One small change per branch. `main` must always pass CI.

## Steps

1. Start clean and current:
   ```bash
   git status --short            # must be empty, or the changes must be yours
   git switch main && git pull
   git switch -c feat/<short-name>   # or fix/ docs/ test/ chore/ perf/
   ```
2. Make the change with its tests and docs (see `docs/CONTRIBUTING.md`).
3. Verify locally:
   ```bash
   npm run typecheck && npm test && npm run build
   npx playwright test e2e/<area>.spec.ts     # the area you touched
   npm run e2e                                # the whole suite, once, with nothing else on port 8123
   ```
4. Commit and push the branch:
   ```bash
   git add -A          # only if `git status` shows nothing that is not yours
   git commit -m "feat: <what changed for the player>"
   git push -u origin feat/<short-name>
   ```
5. Merge. Preferred: open a pull request (GitHub MCP `create_pull_request`, then `pull_request_review_write` with a
   short review, then `merge_pull_request`). If the PR tool opens an interactive form or is not available, merge locally:
   ```bash
   git switch main && git pull
   git merge --no-ff feat/<short-name> -m "Merge feat/<short-name>: <summary>"
   git push origin main
   git branch -d feat/<short-name>
   ```
6. Check CI for the new `main` commit (`.github/workflows/ci.yml` runs typecheck, unit tests, build and the whole
   e2e suite). Without a token GitHub allows 60 API calls an hour, so poll every minute or two:
   `https://api.github.com/repos/vinay-ghate/voice-city/actions/runs?per_page=3` and match `head_sha`.
   If CI fails, read the annotations of the job's check run (Playwright posts the failing test and error there),
   fix on a new branch, and repeat.
7. Deploy only if the owner wants it (skill `docker-deploy`).

## Rules

- Never force-push `main`, never rewrite published history, never `git reset --hard` other people's work.
- Another AI session in the same folder shares this working tree. Do not commit changes you did not make; ask, or
  use a separate worktree: `git worktree add ../voice-city-2 -b <branch>`.
- Commit messages say what changed for the player (`feat: aim dot locks onto targets`), not which files changed.
