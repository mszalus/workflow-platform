# Work Item Tracker on BPMN

How work items behave on top of the BPMN engine. Why it is built this way is in [decisions.md](../decisions.md); the components are in [architecture/](../architecture/README.md).

A **work item** has a few fixed fields and any number of custom fields. Its lifecycle is a BPMN process drawn in the workflow editor, and every item owns exactly one process run.

## Data ownership: what is copied between engine and database

| Data | Owner | Copy |
|---|---|---|
| Item fields, custom field values, comments, attachments | `wf_item`, `wf_comments`, `wf_item_attachment` | None. The engine only receives `itemId` |
| Current status | Engine (token position) | `wf_item.status_key`, `status_name`, `status_category`, written in the same transaction when the engine enters a status |
| Assignee | `wf_item.assignee` | None. Engine tasks stay unassigned because "my items" queries `wf_item` |
| Candidate groups of a status | `flowable:candidateGroups` in the model | None. A user's own groups come from the `groups` claim of the token |
| Status history | `wf_item_transition` (from, to, flow, actor, time, workflow version, reason) | The audit log also records each move, and the History panel reads it from there |
| Workflow definition | Engine repository | The parsed `WorkflowDescriptor` (statuses, transitions) is cached in memory and not persisted |
| Process variables | `itemId`, plus a transient `transition` | None. Item fields are not copied into variables |

## Tracker profile

The *tracker profile* is this project's own concept: the subset of BPMN that the tracker accepts, plus the `wfp:statusCategory` attribute (`OPEN`, `TODO`, `IN_PROGRESS` or `DONE`). `wfp:` is a custom XML namespace (`http://wfp.com/schema/tracker`); the BPMN XSD allows foreign attributes, so engines ignore it.

A **status** is a user task, or a subprocess that carries `wfp:statusCategory` (a *status subprocess*). User tasks inside a status subprocess are steps of that one status, not statuses of their own, and need no category.

A **transition** is a named outgoing flow of the exclusive gateway directly after a user task status. Deploy sets the condition `${transition == '<flowId>'}` on each of those flows, replacing any existing one. A status with a single outgoing flow has one transition. An interrupting message event subprocess (for example *Cancel*) is a transition available from any status.

A status subprocess is left by completing its steps, not by a transition. It offers no transitions; the item shows the open steps, and `POST /api/items/{key}/steps` completes one. When the last step finishes, the subprocess ends and its outgoing flow fires on its own. Deploy writes no conditions on a gateway after it, as with a gateway after a service task.

**Who may act:** only members of a status's candidate groups may move an item out of it, including by a transition available from any status. Only members of a step's candidate groups may complete it. Without candidate groups anyone in the tenant may, and an admin always may. Others get a 403, and the item doesn't offer them the transition or step. A status subprocess has no candidate groups of its own, so a transition available from any status stays open to everyone there.

**Rules:**
1. Only these elements are allowed: start event, end event, user task, service task, exclusive gateway, subprocess, event subprocess with an interrupting message start, interrupting boundary timer. Parallel gateways are allowed only inside a status subprocess, and a status can't be multi-instance.
2. Exactly one start event. Following automatic nodes (service tasks, gateways) from it must reach exactly one status, which is the item's initial status.
3. Every status has a valid `wfp:statusCategory` and a unique name. At least one status is `DONE`.
4. Every outgoing flow of a gateway that follows a status is named, and names are unique per gateway.
5. Every status is reachable from the start, and an end event is reachable from every status.
6. A status has exactly one outgoing flow: to the exclusive gateway that holds its transitions, or straight to the next node. Two flows out of a task would be an implicit parallel split.

The validator and `describe()` both work on the engine-neutral `WorkflowGraph`, so all the rules live in one place, in Java.

**Editor (`frontend/apps/web/src/bpmn-editor`):**
- The palette and context pad offer only elements of the profile. Boundary timers and event subprocesses are made through the replace menu, which isn't restricted; anything off-profile made there is flagged by live validation.
- The properties panel has a status-category dropdown on user tasks and subprocesses (not event subprocesses).
- On change (debounced) the editor calls `POST /api/workflow/workflows/validate`, which returns `[{elementId, rule, message}]`. Unreadable XML comes back as one violation with rule 0. The editor marks the offending elements and lists the problems; clicking one selects its element.
- Deploy runs the same validator on tracker workflows (XML that sets a `wfp:statusCategory`) and rejects one with errors as a 400 whose `details.violations` lists them. Plain BPMN processes deploy unchecked.
- Deploy removes `assignee`, `owner`, `dueDate` and `priority` from the user tasks of a tracker workflow. The app reads none of them, but Flowable evaluates them, and a value it can't resolve would block item creation.

## Moving open items to a new workflow version

On deploy the admin chooses to **keep** open items on their current version (the default) or **move** them. A dry run first shows how many items fall into each outcome below.

For each open item, choose the target status:
1. The current status, if its element id exists in the new version.
2. Otherwise, walk `wf_item_transition` backwards (most recent first) and take the first status whose id exists in the new version.
3. Otherwise, the new version's initial status (a reset).

Then cancel the old run and start one on the new version at the target status. This records a transition row with reason `WORKFLOW_UPGRADE` and an audit entry. Item fields are untouched.

The move runs within the request, one transaction per item. An item that fails stays on its old version and is counted as failed.

This depends on element ids staying stable across edits. The editor preserves them when a status is renamed.

**Limits (accepted):** only wait states move, so automation in flight at the time is dropped. Progress inside a status subprocess restarts. Boundary timers restart.

## Swapping the engine

All Flowable code is in the adapter package `com.wfp.workflow.engine.flowable`, and `EngineBoundaryTest` fails the build if `org.flowable` is used outside it.

- **Camunda 7 and its community forks (Operaton, CIB seven):** the closest fit. They share Flowable's Activiti heritage, have a near-identical API, support tenant ids, and have `startBeforeActivity` for moving items. Camunda 7 Community Edition has reached end of life, so the forks are the open-source option. Stored BPMN needs a one-time `flowable:` to `camunda:` rewrite.
- **Activiti:** feasible, but check its start-at-activity support before relying on moving items.
- **Camunda 8 (Zeebe):** out of scope. It is a remote, async engine with no runtime queries in the same process, and it needs a licence to self-host in production.

## Ideas, not scheduled

- Saved filters.
- Watchers and @mentions.
- Links between items (*blocks*, *relates to*).
- **Request portal:** forms that create items in a service-desk project, SLA timers per request type, and "my requests" for the people who submit them.
