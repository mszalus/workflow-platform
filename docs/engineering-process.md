# Engineering Process

How a change travels from an idea to `main`. What to build (FR and NFR) lives in GitHub Issues
and `docs/design/`. This file covers only how we work.

## Sessions

| Session | Owns | Branches |
|---------|------|----------|
| Process session | This document, `.claude/` (settings, hooks, agents, commands), which CI gates exist, branch protection, issues labelled `process` | `chore/*` |
| Work sessions | All other issues: code, tests, docs, CI fixes | `feat/*`, `fix/*`, `docs/*` |

- Sessions share nothing but committed files and GitHub. A decision that is not written down in the repo or an issue does not exist for the other session.
- A session reads `CLAUDE.md` and `.claude/` when it starts. After a process PR merges, restart the work sessions or tell them to re-read `CLAUDE.md` and this file.
- A session handles one issue, on one branch, with one PR, in the main checkout. After handover it watches the PR's checks (see "After handover"), then it stops: the owner merges and starts the next issue in a new session.
- A session that starts on an issue first checks whether it already has a branch or a draft PR. If it does, it reads the PR description and reports the current state and the next step before doing anything else.
- A worktree (`.claude/worktrees/`) is only for a second session running at the same time, or for a background session, which Claude Code requires to use one; either way it is one worktree per session, not per item.

## Tasks

- Open work is GitHub Issues. Milestones are the phases, worked in order; the `process` label marks work for the process session.
- Any session that finds a problem it is not fixing right now opens an issue for it (`gh issue create`), with the evidence.
- A PR that finishes an issue says `Closes #<n>` in its description, so the merge closes it.
- The task state lives in the draft PR description (see "Task state"), so a new session can continue from it.
- Designs longer than an issue belong in `docs/design/`, linked from the issues. Decisions, with their reasons and rejected options, get a line in `docs/decisions.md`.

### Task state

Open the draft PR early and update its description when a decision is made, not at the end:

```markdown
Closes #<n>

## Goal
What is true when this is done.

## Decisions
- <decision>: <reason>

## Rejected options
- <option>: <why not>

## Do not touch
- <file or area>: <reason>

## Next step
The one thing to do next.
```

## Branches and merging

- `main` is protected. Changes land only through a PR, and `backend-build`, `frontend-build`, `helm-lint`, `acceptance-tests`, `e2e-playwright`, `docker-build` and `claude-review` must pass. Nobody pushes to `main` directly, admins and Claude included.
- One branch per logical change, named `feat/`, `fix/`, `docs/` or `chore/` plus a short slug. Branch from current `main` and merge within days.
- Claude opens the PR: as a draft while work is in progress, and ready for review once the local gates pass.
- **Only the human merges**, after reading the diff. Claude never merges, including its own `chore/` PRs.
- Merge with a merge commit. GitHub deletes the remote branch on merge; the session that owns the worktree then removes it (`git worktree remove <path>`) and deletes the local branch (`git branch -d`).

## Gates

| When | What runs | Defined in | Blocks |
|------|-----------|------------|--------|
| Claude runs `git commit` | `./gradlew test` and frontend unit tests | `.claude/hooks/pre-commit-tests.sh` | the commit |
| Claude runs `git push` | `./gradlew build` and frontend unit tests | `.claude/hooks/pre-push-tests.sh` | the push |
| PR opened or updated | `backend-build`; `frontend-build` (lint, format, typecheck, `npm audit`); `helm-lint` | `.github/workflows/ci.yml` | the merge |
| PR opened or updated | `acceptance-tests` (BDD against a fresh Docker stack) | `.github/workflows/ci.yml` | the merge |
| PR opened or updated | `e2e-playwright` (Playwright against a fresh Docker stack) | `.github/workflows/ci.yml` | the merge |
| PR opened, updated or labelled | `claude-review` (Claude code review with a verdict) | `.github/workflows/claude-code-review.yml` | the merge, when the verdict is `BLOCK` |
| PR opened or updated | `docker-build` (builds the images once for all jobs, and Trivy); `acceptance-tests` and `e2e-playwright` wait for it | `.github/workflows/ci.yml` | the merge |
| Push to `main` | The PR jobs | `.github/workflows/ci.yml` | nothing; a red run becomes an issue in the current Phase 0 milestone |
| Weekly | OWASP dependency check, `npm audit` | `.github/workflows/security.yml` | nothing; a failed run opens an issue, or comments on the open one |

- Both hooks skip the tests when every changed file is `*.md`, under `docs/` or under `.claude/`.
- The hooks fire only for commands Claude runs, not for git in your own terminal. Branch protection is the safety net; the hooks exist to fail fast.
- E2E tests run in CI, not locally before a push: CI starts a fresh stack, while every local checkout shares one Docker stack.
- Doc screenshots are not part of the E2E run. Refresh them on purpose with `cd e2e && npm run screenshots` and commit them in a `docs/` PR. The run first creates the `DEMO` project it photographs (`npm run demo-data`), so it works on a fresh stack; use a fresh stack to keep other test data out of the pictures.
- Known gaps in these gates are issues labelled `process`: `gh issue list --label process`.

## Local Docker stack

There is one local stack per machine. The compose file uses fixed container names and host ports, so every checkout and worktree starts, stops and rebuilds the same containers. It is for manual testing and debugging; E2E tests run in CI.

- Rebuild before testing a branch locally: `docker compose -f docker/docker-compose.yml up -d --build`. Otherwise you test whatever was built last, possibly from another branch.
- Never run `docker compose down -v` while another session may be testing: it wipes the shared database.
- Data piles up across runs, so tests must not assume an empty database.

## Planning and review

Human attention goes to two checkpoints: approving the plan and reviewing the PR.

1. **Plan.** Every issue starts with the short plan described under "How we work" in `CLAUDE.md`. The human approves it before code is written.
2. **Build.** The work session implements the plan and commits and pushes through the hooks.
3. **Self-review.** For changes to security, tenancy, events or the database schema, run `/code-review` before marking the PR ready.
4. **PR review.** The Claude review comments and gives a verdict, CI gates the merge, and the human reads the diff and merges. The merge closes the issue.

### After handover

Once the local gates pass, Claude marks the PR ready and says so right away, so the owner can review while the checks run. Claude then watches the required checks, including `claude-review`, in the background with `gh pr checks <n> --watch --required`. Start it only when the checks of the latest run are listed; before that it can exit early or report the previous run. Start it again after every push or re-run. Jobs that need the builds are listed only after the builds finish, so before reporting green, check that every required check (see "Branches and merging") is listed and passed.

| Result | What Claude does |
|--------|------------------|
| All green | Says so in one short message, then stops |
| Simple failure: caused by the PR, with one obvious fix within the issue's scope | Says what failed, fixes it and pushes. Then says which commit is new and what changed, because the owner may already be reviewing |
| Looks flaky | Re-runs the job once and says so |
| Anything else | Changes nothing. Reports the cause, the options and a recommendation, and the owner decides |

The owner decides, for example, when:

- the fix changes behaviour, the approved plan or the scope
- there is more than one reasonable fix
- a test or a gate would have to be weakened, skipped or changed to pass
- `claude-review` gives `BLOCK` and the finding is debatable
- the cause is unclear, is outside the PR, or already exists on `main`
- the first fix or the re-run did not work

When in doubt, Claude asks.

### Claude review verdict

Claude reviews every PR in the `claude-review` job and posts its comments as `github-actions[bot]`. The summary comment starts with a verdict:

- `Verdict: PASS`: no findings, or only minor ones. The check passes.
- `Verdict: BLOCK`: at least one finding must be fixed first (wrong behaviour, data loss, a tenant or authorization leak, a broken build or deployment). The check fails and GitHub refuses the merge.

To clear a `BLOCK`:

- **Fix it.** Push a commit. The review runs again and gives a new verdict.
- **Override it**, when the finding is wrong or you accept it. Add the `review-override` label to the PR: in the PR's right-hand sidebar under **Labels**, or with `gh pr edit <n> --add-label review-override`. The job runs again without a review, passes within a minute, and the PR can be merged. Say in a PR comment why you overrode it.

Only the owner sets the label. Claude never does, by any route: it fixes the finding, or says in a PR comment why it thinks the finding is wrong and leaves the decision to the owner. `.claude/settings.json` denies the `gh pr edit` command; other routes, such as `gh api`, are not blocked.

While the label is set, later pushes are still reviewed, but the verdict does not block. Remove the label (`gh pr edit <n> --remove-label review-override`) to make the review block again. Only people with triage access or higher can add labels.

If the check fails with "posted no verdict", the review itself did not finish: re-run the job from the PR's **Checks** tab.

## Delegating to subagents

Work sessions may delegate to the project subagents in `.claude/agents/`:

| Agent | Model | Use for |
|-------|-------|---------|
| `test-runner` | Haiku | Running test suites and reporting only the failures |
| `ci-triager` | Sonnet | Finding the root cause of a failed GitHub Actions run (read-only) |
| `Explore` (built in) | default | Broad read-only searches across the codebase |

- Delegate work that is mechanical and ends in a short summary, or that can run in parallel.
- Keep design, cross-service changes and anything touching tenancy or security in the main session.
- Don't delegate a task that takes less effort than explaining it. A subagent starts with no context.
