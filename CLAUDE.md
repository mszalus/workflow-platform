# CLAUDE.md — Workflow Platform

Multi-tenant BPMN workflow platform. Users design workflows visually (bpmn-js), deploy them, and teams track work items through them in the tracker app. Every action is audited, custom fields are defined per project and item type, and the notification bell polls every 30 seconds.

One backend service, `services/app`, reached through the web app's nginx `/api` proxy. The React apps are in `frontend/apps/`, the local stack in `docker/docker-compose.yml`.

## Project Context

Personal project. Nothing is deployed and no data needs to be preserved. No backward compatibility is needed for APIs, data or configuration. GCP is frozen: it is the planned test environment, but its files are not maintained until the owner unfreezes it.

Frozen paths. Do not edit, delete or clean up:

- `terraform/`
- `deploy/gcp/`
- `helm/workflow-platform/values-gcp.yaml` and `helm/workflow-platform/templates/cluster-secret-store.yaml`
- `docs/design/gcp-deployment.md`
- `docs/reports/terraform-helm-gcp-report.md`

When a change makes them more outdated, add a line to issue #44 instead. Keep the open issues in the milestones "Parked: GCP deployment" and "Phase 3: GCP observability readiness". The charts in `helm/charts/` also serve the local setup and are not frozen.

## How we work

- One issue per session, one branch, one PR. Hand over the PR, watch its
  checks ("After handover" in docs/engineering-process.md), then stop: the
  owner merges and starts the next issue in a new session.
- Before writing code, give a plan of at most 10 lines: the cheapest
  option that solves it, what it gives up, and what you assumed
  matters to the owner. If a cheaper option gives most of the value,
  recommend it. Wait for approval.
- Keep the task state in the draft PR description and update it with
  every decision. Format: docs/engineering-process.md.
- Do not widen an issue. Anything else you find becomes a new issue.
- Issues labelled `learn` are the owner's to solve. Explain, give the task and review. Do not write the solution unless asked.

Sessions, branches, gates, review and subagents are described in [docs/engineering-process.md](docs/engineering-process.md). Only the human merges.

## Code

- **Simplest design that meets today's need**: No features, abstractions, configurability or error handling for cases that nobody asked for or that cannot happen.
- **Standards before custom builds**: Prefer an existing standard or tool the stack already has (BPMN plus the bpmn-js editor, Flowable, Keycloak, PostgreSQL `jsonb`) over writing our own engine, DSL or framework.
- **Thin facades only at replaceable boundaries**: Put a third-party engine that may be swapped (Flowable → Camunda 7, Operaton, Activiti) behind a small interface written in domain terms, with one adapter. Don't wrap stable libraries.
- **Fewer moving parts**: Don't add a service, module, queue or copy of data when an existing one can own it. Data that must change together belongs in one service and one transaction.
- **Surgical changes**: Every changed line traces to the request. Match the existing style, and don't improve or refactor adjacent code.
- **Remove what you replace**: When a change removes or replaces something, search the whole repo for everything that depended on it (scripts, infra, CI, docs) and remove that in the same PR. Exception: frozen GCP files; note the drift in #44. Unrelated dead code: open an issue.
- **No history in code**: Code should read as if it was written once, knowing today's requirements. How we got there belongs in git history. Before keeping something "just in case", name who uses it. If you can't, delete it.
- **Minimal comments**: Express intent through names and extracted helpers. Comment only what naming cannot express, such as a non-obvious library workaround.

## Verification

- Turn the task into a check that can fail: reproduce a bug with a test before fixing it, and have tests pass before and after a refactor.
- Build, run the tests, and start the application if infra is available before claiming done. `./gradlew build` and `npm run typecheck` must pass before a PR is marked ready.
- Make logical commits: one per feature or fix, not one per file.

## Where Things Live

| Need | Look in |
|------|---------|
| Open work | GitHub Issues: `gh issue list`. Milestones are the phases; the `process` label marks engineering-process work |
| Architecture and the reasons behind it | [docs/architecture/](docs/architecture/): `concepts.md`, C4 diagrams, data model |
| Behaviour rules and designs for upcoming work | [docs/design/](docs/design/) |
| Past decisions, their reasons and rejected options | [docs/decisions.md](docs/decisions.md) |
| Build and run commands, API overview | [README.md](README.md) |
| User and admin guides | `docs/user-manual.md`, `docs/admin-manual.md` |

## Tenancy

Every request is tenant-scoped: validated JWT `organization` claim (exactly one Keycloak Organization, whose alias is the tenant id) → `TenantInterceptor` → `TenantContext` → Hibernate `tenantFilter` and the `tenantId` argument on every Flowable call. A query or engine call without the tenant is a cross-tenant data leak. Read the Multi-Tenancy section of [docs/architecture/concepts.md](docs/architecture/concepts.md) before changing any of these layers.

## Known Pitfalls

1. **Port conflicts**: Local PostgreSQL on 5432 conflicts with Docker. Docker compose maps PG to `5433` externally
2. **Hibernate tenant filter**: `tenantFilter` is defined once, at package level in `com/wfp/workflow/entity/package-info.java`. Entities declare `@Filter` only; a second `@FilterDef` with that name throws at boot
3. **Flowable + H2 tests**: Requires `MODE=LEGACY` in the JDBC URL, not `MODE=PostgreSQL`

## Testing

- Authenticated endpoint tests use Spring Security's `jwt()` request post-processor with an `organization` claim (`List.of(tenant)`); service-layer tests use `TenantContext.runAs`
- Frontend unit tests: `cd frontend && npm test`
- Acceptance tests (Cucumber in `tests/bdd-acceptance`, Playwright in `e2e/`) run in CI against a fresh Docker stack
