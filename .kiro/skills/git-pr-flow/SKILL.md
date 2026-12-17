---
name: git-pr-flow
description: Branch, commit, push, open PR, review and merge for each small step.
---
1. git switch main; git pull. 2. git switch -c <type>/<short-name> (feat, fix, docs, chore, test).
3. Make one small change with tests and docs. Run npm test and npm run build.
4. Commit with a conventional message; git push -u origin <branch>.
5. Open a PR with the GitHub MCP (create_pull_request), body: what, why, how tested.
6. Review the diff (pull_request_read), leave a review comment, fix issues.
7. Merge with merge_pull_request (squash). Owner enabled auto-approve.
8. git switch main; git pull; delete the local branch.
Only touch this folder and vinay-ghate/voice-city.
