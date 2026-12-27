# Decisions

One line per decision, with the reason and what was rejected or given up. A decision that needs a full page gets `docs/adr/NNNN-title.md`, linked from its line here.

Reasons are copied from the repo, issues, PRs or commits. Where none was written down, the line says "reason not recorded". The IDs (R-1, S-1) are the ones that older issues and PRs refer to.

## Project

| Decision | Reason | Rejected or given up |
|---|---|---|
| GCP is frozen, not deleted (#139) | The owner wants to test on GCP once the rest of the work is done. Until then its files are not maintained, and drift is noted in #44 | Deleting the GCP files |
| No separate reviewer that only looks for things to delete (#139) | The existing Claude review already checks PRs against `CLAUDE.md`. Reconsider after five PRs if leftovers still get through | A second reviewer |
| Architecture diagrams are Mermaid files in `docs/architecture/` | Editable, version-controlled and rendered by GitHub | Not recorded |
| CI builds the images once, in `docker-build`, and the test jobs load them (#172) | Three builds per run downloaded the same dependencies, and Maven Central refused some with status 429. All jobs now test the scanned image | Caching between runs, which needs a restructured Dockerfile; each run still downloads once. A failed build or scan also skips the test jobs |
| Checkstyle runs without suppressions | Reason not recorded | Not recorded |

## Architecture

| Decision | Reason | Rejected or given up |
|---|---|---|
| R-1: `custom-fields-service` is folded into `app` | Values and definitions sit next to the items; one service fewer | Nothing |
| R-2: `notification-service` is folded into `app` | A notification is written in the same transaction as the change that causes it | Scaling notifications independently, not needed at this size |
| R-3: `audit-service` is folded into `app` | Audit can't miss a change or record one that rolled back | A separate audit store that application code can't touch |
| R-4: no RabbitMQ and no events library | Nothing consumes events after R-2 and R-3 | An integration point for external consumers. If one appears, add a transactional outbox |
| R-5: no gateway; the web container (an Ingress in Kubernetes) proxies `/api` | The browser sees one origin and needs no CORS; `app` validates the JWT itself | A central place for rate limiting or request filtering, neither of which was used |
| R-6, S-1: one web app instead of `admin-portal` and `user-portal`, with an Admin section only for the `admin` role | Removes the build order between frontend packages | Admin and user UIs that deploy separately |
| R-7: no shared Java libraries | They only existed to share code between services | Nothing, with one service |
| R-8: unused code is removed, including the process, task and history API | The item API replaces it, or nothing used it | Nothing in use |
| R-9: one database schema with one Flyway history | No environment holds data worth migrating | Nothing |
| R-10: local observability is an optional compose profile (`--profile observability`) | With one service there is no tracing across services left to follow | Traces and dashboards that are always on; deleting the stack |
| R-11: Flowable history is off | The platform never reads engine history, and moving items works without it (`HistoryOffMoveTest`) | The engine's own audit trail, which duplicates `wf_item_transition` |
| R-12: two roles, `admin` and `user` | The `manager` role was unused | A middle role, until someone needs one |
| Roles are checked per operation, not per resource (#97) | The tracker screens need every user to read projects, field definitions and workflow BPMN | Gating whole resources |
| A tenant is a Keycloak Organization whose alias is the tenant id (#76) | The alias equals the earlier tenant id, so no stored data changed. Reason for the move itself not recorded | The `tenant_id` user attribute |
| A token with no organization or several is refused (#76) | The platform assumes one tenant per token | Letting the user pick a tenant at login |
| Logs, traces and metrics use JSON on stdout, OpenTelemetry and Prometheus | Ready for Google Cloud's logging, tracing and metrics with only environment changes | Not recorded |
| Containers run as non-root | Reason not recorded | Not recorded |

## Work items and workflows

The rules that follow from these are in [design/work-item-tracker.md](design/work-item-tracker.md).

| Decision | Reason | Rejected or given up |
|---|---|---|
| The product is a service desk / request tracker | BPMN automation (approvals, SLAs) sets it apart from Jira-lite tools | A Jira Software clone |
| An item's lifecycle is a BPMN process | BPMN and the existing editor give visual design, plus automation that a status table can't express | Our own status-machine engine; Flowable CMMN, which is much heavier to learn and model |
| `wf_item` is the record of truth, and each item owns exactly one process run | Items must be listable, searchable and editable without the engine | Not recorded |
| Items live in the same schema and transaction as Flowable (first in `workflow-service`, now `app`) | The status copy and the engine state commit together | Syncing between services through events |
| Every process run belongs to an item | Avoids two parallel concepts, bare processes and items | Bare processes |
| A few fixed fields; everything else is a custom field, stored as `jsonb` on `wf_item` | Lists filter and sort on both kinds in one SQL query | Not recorded |
| A status is a user task with a category | The category drives the board columns and what counts as resolved | Not recorded |
| Transitions are the named flows of the gateway after a status | Several paths give several buttons, and gateways after service tasks stay automatic | Not recorded |
| Deploy writes the transition conditions | The condition syntax is an engine detail, and imported BPMN works too | Letting the editor generate them |
| A transition from any status is an interrupting message event subprocess | Avoids drawing an arrow from every status | An arrow from every status |
| *Done* is a user task with a *Reopen* flow; the run ends only at an end event | A finished process can't be resumed | Not recorded |
| Parallel work only inside a subprocess that counts as one status | An item is always in exactly one status | Not recorded |
| Candidate groups are Keycloak groups, read from the `groups` claim (#158) | Teams are separate from the two platform roles (R-12), and Keycloak already manages membership (S-8) | Matching realm roles, which needs no Keycloak change but makes every team a platform role |
| The editor offers no candidate users (#160) | Nothing enforced them, and Keycloak groups already say who may act | Enforcing them next to the groups: usernames fixed in the workflow need a new deployment for every personnel change. Imported BPMN that has the attribute still deploys, and the attribute is ignored |
| The editor offers no assignee, form key, due date or priority on user tasks (#166) | The app read none of them. An item has its own assignee and priority | Giving them an effect on the item: it needs rules for when the workflow overwrites what people set, and new item features for due dates and forms. |
| Deploy removes assignee, owner, due date and priority from user tasks (#167) | The app reads none of them, but Flowable evaluates them, and a value it can't resolve blocked item creation | Refusing such a workflow: it needs rules for which values Flowable can resolve, and would refuse valid ones, such as a variable set by an earlier service task |
| Admins may act without being in the candidate groups (#158) | Owner's decision; reason not recorded | Approvals that bind admins too |
| A status subprocess is left by completing its steps (#96) | With parallel steps nobody can tell whose completion is last, so the same button would behave differently for different people | Choosing the exit in the last step |
| Flowable sits behind the `WorkflowEngine` interface with one adapter; stored BPMN keeps `flowable:*` attributes | Another engine then needs a new adapter and a one-time rewrite of the stored XML | A second adapter and an engine-neutral namespace, both over-engineering for now |
| The editor writes `flowable:*` attributes through a moddle descriptor and its own properties panel | Produces the XML attributes directly | Not recorded |
| An edit must carry the version it started from, and a conflict returns 409 (`@Version` on `Item`, #152). Replaces "`@Version` is rejected for now" from #139 | The owner prefers a failing save over a merge. `@Version` alone would not catch a stale form, so the client sends the version it loaded | `@DynamicUpdate` and sending only changed fields: both merge silently |
| Attachments are stored in PostgreSQL, up to 10 MB, without virus scanning (#124). Replaces S-5, which left them out of the first version | Reason not recorded. Scanning is needed before outside users can upload | Object storage |
| Item history is read from the audit log (#119) | It already records status moves, field changes and who made them, so no second query or join is needed | Reading `wf_item_transition` |
| Deferred: a simple mode that generates BPMN from a status table, Camunda 8, a JQL-style query language, sprints | Over-engineering for now. Camunda 8 is also a remote engine that needs a licence to self-host | |

## Screens

| Decision | Reason | Rejected or given up |
|---|---|---|
| S-2: board columns are the status categories: Open, To do, In progress, Done | Works across item types that use different workflows | One column per workflow status |
| S-3: dropping a card on a column runs the transition into that category | Reason not recorded | Buttons on the item only |
| S-4: the admin defines item types per project, each with one workflow | Reason not recorded | A fixed global list |
| S-6: the item shows its workflow diagram, read-only | Reason not recorded | Leaving it out |
| S-7: notifications are a bell with a dropdown, polled every 30 seconds | Real-time push needs new infrastructure | Real-time push (SSE); a separate page |
| S-8: users and groups are managed in the Keycloak admin console | Reason not recorded | Our own user screens |
| S-9: no dashboards or reports in the first version | Reason not recorded | A project summary page |
