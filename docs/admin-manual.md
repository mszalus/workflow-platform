# Admin Manual — Workflow Platform

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Admin Section](#admin-section)
4. [Projects](#projects)
5. [Workflows](#workflows)
6. [Workflow Editor](#workflow-editor)
7. [Fields](#fields)
8. [Audit Log](#audit-log)
9. [Keycloak Administration](#keycloak-administration)
10. [Docker Deployment](#docker-deployment)
11. [Kubernetes Deployment](#kubernetes-deployment)
13. [Troubleshooting](#troubleshooting)

---

## Overview

The **Admin** section of the tracker app gives administrators the tools to:

- Create projects and map their item types to workflows
- Design and deploy BPMN workflows with a visual editor
- Configure custom fields by project and item type
- View the audit log of all platform activity

**URL:** `http://localhost:5175` (local development)

---

## Architecture

```
┌─────────────┐
│ Tracker app │
│  :5175      │
└──────┬──────┘
       │ nginx /api proxy
       │
         ┌──────▼───────┐
         │   Workflow   │
         │custom fields,│
         │notifications,│
         │    audit     │
         │    :8081     │
         └──────┬───────┘
                │
         ┌──────┴──────┐
         ▼             ▼
    ┌────────┐    ┌────────┐
    │Postgres│    │Keycloak│
    │ :5433  │    │ :8180  │
    └────────┘    └────────┘
```

### API Routing

The web app's nginx proxies `/api/` unchanged to `app:8081`. The service serves the
external paths itself (`/api/workflow/**`, `/api/fields/**`, `/api/notifications/**`, `/api/audit/**`)
and validates the JWT on every request. In development, Vite proxies `/api` to `localhost:8081`.

### Events

Workflow events (`task.created`, `task.assigned`, `task.completed`, `task.delegated`, `process.started`) are handled inside app: each one creates its in-app notification and its audit entry in the same transaction as the change. There is no message broker.

---

## Admin Section

Open the app and log in with an admin account (for example `admin-a` / `password`). The **Admin** section appears in the sidebar only for the `admin` role, and `/admin` pages redirect anyone else to My work. The API enforces the same role.

**Users and groups** opens the Keycloak console. See [Keycloak Administration](#keycloak-administration).

---

## Projects

![Projects](screenshots/admin-projects.png)

Click **+ New project**, then enter:

- **Key** — 2 to 10 capital letters or digits, starting with a letter. Item keys are built from it, such as `PROJ-12`.
- **Name**
- **Item types** — at least one, each using a workflow. The built-in **Default** workflow is always available, so a new tenant can create projects right away.

**Edit** changes the name and adds or removes item types. The key, and the workflow of an existing item type, are fixed. An item type cannot be removed while it has items or field definitions.

---

## Workflows

![Workflows](screenshots/admin-workflows.png)

The table shows the latest version of each deployed workflow. **Edit** opens it in the editor, and **Export BPMN** downloads it. Click **+ New** to start a new workflow or to import a file.

Every tenant also has the **Default** workflow, marked **Built-in**: New → To do → In progress → Done, with **Reopen** and **Close** from Done, one status per board column. It is shared by all tenants, so it can be neither edited nor deleted, and the id `default` is reserved for it. **Use as template**, available on every workflow, copies that workflow under a new id and name of your choice into the editor, where you change it and deploy it as a separate workflow. The id must not belong to an existing workflow. To change a workflow of your own in place, use **Edit**: deploying then adds a new version of the same workflow.

---

## Workflow Editor

![Workflow editor](screenshots/workflow-editor.png)

### BPMN Editor

The editor is based on [bpmn-js](https://bpmn.io/toolkit/bpmn-js/) with Flowable extensions. It provides:

- **Visual canvas** — drag-and-drop BPMN elements (tasks, events, gateways, sequence flows)
- **Properties panel** (right sidebar) — configure element properties
- **Palette** (left sidebar) — the elements a tracker workflow may use: start and end events, user task (a status), service task, exclusive gateway and subprocess. Boundary timers, event subprocesses and parallel gateways are made through an element's replace menu (the wrench)
- **Problems** (below the canvas) — the tracker rules the diagram breaks, checked as you edit. Invalid elements are outlined in red with a **!** badge; click a problem to select its element

### Supported BPMN Elements

| Element        | Description                                    |
|----------------|------------------------------------------------|
| Start Event    | Process entry point                            |
| End Event      | Process exit point                             |
| User Task      | Human task assigned to a user or group         |
| Service Task   | Automated task (Java class, expression, delegate) |
| Exclusive Gateway | Decision point (XOR split/join)             |
| Parallel Gateway  | Parallel split/join                          |
| Sequence Flow  | Connection between elements                    |

### Status Category

User tasks and subprocesses have a **Status** group with a **Status category**: Open, To do, In progress or Done. A user task with a category is a status of the tracker workflow; the category decides the board column. Every status needs one, and at least one status must be Done.

### Flowable Properties

The properties panel includes Flowable-specific configuration:

#### User Task Properties
| Property         | Description                                         |
|-----------------|-----------------------------------------------------|
| Candidate Groups| Comma-separated names of the Keycloak groups whose members may move an item out of the status, or complete the step. Empty means everyone; admins always may |

#### Service Task Properties
| Property            | Description                                     |
|--------------------|-------------------------------------------------|
| Java Class         | Fully qualified class name for JavaDelegate     |
| Expression         | UEL expression (e.g., `${myService.execute()}`) |
| Delegate Expression| Expression resolving to a JavaDelegate          |
| Result Variable    | Variable to store the result                    |

#### Async Properties (all activities/gateways/events)
| Property    | Description                                |
|------------|---------------------------------------------|
| Async      | Enable async execution                      |
| Async Before | Execute before the element asynchronously |
| Async After  | Execute after the element asynchronously  |
| Exclusive    | Exclusive async execution (no parallel)   |

### Importing BPMN Files

You can import existing BPMN 2.0 XML files into the visual editor:

1. Click **Import BPMN** in the top-right toolbar
2. Select a `.bpmn` or `.bpmn20.xml` file from your computer
3. The diagram renders in the canvas and the workflow name auto-fills from the filename
4. Review and edit the process in the visual editor
5. Click **Deploy** to deploy it to the Flowable engine

Deploying a workflow that uses status categories removes the assignee, owner, due date and priority from its user tasks, because items have their own assignee and priority. Keep the original file if another tool needs these values.

Compatible sources for BPMN files include:
- [Flowable GitHub repo](https://github.com/flowable/flowable-engine) — official samples (Vacation Request, Helpdesk, Review Sales Lead, etc.)
- Any BPMN 2.0 compliant modeler (Camunda Modeler, Signavio, etc.)
- Exported files from this platform's **Export** button

> **Note:** Files using the legacy `activiti:` namespace are supported by Flowable but `flowable:` is recommended.

Sample BPMN files are included in `e2e/samples/` for testing:
- `vacation-request.bpmn20.xml` — multi-step vacation approval with manager review, approval/rejection gateway, and resubmission loop
- `review-sales-lead.bpmn20.xml` — complex workflow with embedded subprocess, parallel gateway, error boundary events, and CRM integration task

### Exporting BPMN Files

Click **Export** to download the current diagram as a `.bpmn` XML file. This preserves the Flowable-specific properties in the diagram (candidateGroups, async settings, etc.).

### Editing Existing Workflows

On the Workflows screen, click **Edit** on any workflow to load its BPMN XML into the visual editor. You can modify the diagram and redeploy — Flowable auto-increments the version number.

### Moving Open Items to a New Version

If open items use the workflow you are deploying, **Deploy** asks what to do with them. They stay on their current version unless you choose **Move them to the new version**. A dry run shows how many fall into each outcome:

- **Same status** — the item's status still exists, so it stays there.
- **Walked back** — its status is gone, so it moves to the most recent earlier status that still exists.
- **Reset** — none of its earlier statuses exist, so it moves to the first status.

Moved items keep their fields and comments, and each move is recorded in the audit log as `item.workflow.upgraded`. Nobody is notified. Progress inside a status with parallel steps restarts, and boundary timers restart.

### Deploying

1. Create or import your BPMN diagram in the editor
2. Enter a **workflow name** in the top-right input
3. Click **Deploy**
4. The process is sent to the app and deployed to the Flowable engine
5. You'll be redirected to the Workflows screen

A tracker workflow (one that uses status categories) is checked against the tracker rules first; if it breaks any, the deploy is refused and the problems are listed below the canvas. The process needs a valid process `id`; deploy marks it executable itself.

---

## Fields

Custom fields attach structured data to items without changing the workflow. **Fields** shows the definitions for the project selected at the top left.

![Fields](screenshots/admin-fields.png)

Click **+ New field**, then enter:

- **Name** — the label users see
- **Key** — the identifier, used in filters as `cf.<key>`
- **Type** — Text, Long text, Number, Date, Date and time, Yes or no, or Select
- **Required**
- **Item types** — tick the types it applies to, or none for all of them
- **Options** — for Select, one per line

A key can repeat within a project only if the item types do not overlap. **Delete** removes the definition. Values already stored on items are kept.

---

## Audit Log

The audit log records every significant change, in the same transaction as the change.

![Audit log](screenshots/admin-audit-log.png)

Filter by **Who** (a username), **What** (an event type) and a date range, then click **Apply**.

### Event Types

| Event Type          | Description                               |
|---------------------|-------------------------------------------|
| `project.created`   | A project was created                     |
| `project.updated`   | A project's name or item types changed    |
| `item.workflow.upgraded` | An item moved to a new workflow version |
| `item.created`      | An item was created                       |
| `item.updated`      | An item changed, with the field changes   |
| `item.transitioned` | An item moved to another status           |
| `item.commented`    | A comment was added to an item            |

---

## Keycloak Administration

Keycloak manages authentication and tenant isolation.

**Admin Console:** `http://localhost:8180/admin`
**Realm:** `workflow-platform`

### Realm Structure

- **Realm:** `workflow-platform` — single realm for all tenants
- **Clients:**
  - `wfp-web` — OIDC client for the tracker app
- **Client Scopes:**
  - `organization` — adds the user's organizations to the JWT `organization` claim
  - `profile` — adds `preferred_username`, `given_name`, `family_name`
  - `email` — adds `email` claim
  - `roles` — adds `realm_access.roles` claim
  - `groups` — adds the names of the user's groups to the `groups` claim

### Managing Users

1. Navigate to Keycloak admin console → Users
2. Click **Add User**
3. Set username, email, first/last name
4. Under **Credentials**, set a password
5. Under **Organizations**, open the tenant's organization and add the user as a member

A new tenant is a new organization. Its **alias** is the tenant id stored with all of the tenant's data, so it can't be changed afterwards.

### Managing Groups

Groups restrict who may move items or complete steps; see **Candidate Groups** under [Flowable Properties](#flowable-properties).

1. Navigate to Keycloak admin console → Groups and create the group
2. Open the group and add users under **Members**
3. Use the group's name, without its path, as a candidate group in the workflow. Give every group a unique name: two subgroups with the same name under different parents count as the same candidate group

Groups are shared by all tenants in the realm, but a user only ever acts within their own tenant. A change of membership applies when the user's token is refreshed.

### Tenant Isolation

Tenant isolation is enforced through the `organization` JWT claim:

1. Each tenant is a Keycloak Organization whose alias is the tenant id
2. The `organization` client scope adds the aliases of the user's organizations to the JWT
3. The app reads the claim from the validated token and filters all database queries by tenant
4. A user with no organization, or with more than one, gets **403 Forbidden** on every API call and the app shows "Your account isn't assigned to an organization", so make every user a member of exactly one organization

### Default Configuration

| User      | Organization |
|-----------|--------------|
| `admin-a`, `user-a` | `tenant-a` |
| `admin-b`, `user-b` | `tenant-b` |

---

## Docker Deployment

### Starting the Full Stack

```bash
# Build all images
docker compose -f docker/docker-compose.yml build

# Start all containers
docker compose -f docker/docker-compose.yml up -d

# Check container status
docker compose -f docker/docker-compose.yml ps
```

### Container Overview

| Container          | Image              | Port  | Description            |
|-------------------|--------------------|-------|------------------------|
| wfp-postgres      | postgres:16-alpine | 5433  | Database (all schemas) |
| wfp-keycloak      | keycloak/keycloak:26 | 8180 | Identity provider      |
| wfp-app           | (built)            | 8081  | Workflow engine, custom fields, notifications, audit |
| wfp-web           | (built)            | 5175  | Tracker app            |

The optional `observability` profile adds four more. Start them with `docker compose -f docker/docker-compose.yml --profile observability up -d`. Use the same option with `down` to stop the whole stack, including these four:

| Container          | Port  | Description            |
|-------------------|-------|------------------------|
| wfp-otel-collector | 4317, 4318, 8888 | Receives traces from app |
| wfp-tempo         | 3200  | Trace storage          |
| wfp-prometheus    | 9090  | Metrics                |
| wfp-grafana       | 3000  | Dashboards for traces and metrics |

Without the profile, `app` regularly logs "Failed to export spans" errors. They are harmless.

### Startup Order

The docker-compose file defines dependencies:

1. **PostgreSQL** starts first (health check: `pg_isready`)
2. **Keycloak** starts after PostgreSQL is healthy
3. **Backend services** start after PostgreSQL is healthy
4. **Frontend containers** start after app

### Viewing Logs

```bash
# All services
docker compose -f docker/docker-compose.yml logs -f

# Single service
docker compose -f docker/docker-compose.yml logs -f app

# Last 100 lines
docker compose -f docker/docker-compose.yml logs --tail=100 app
```

### Database Schemas

PostgreSQL uses separate schemas per service (created by `docker/init-db.sql`):

| Schema          | Service              |
|----------------|----------------------|
| `workflow`     | app (including custom fields, notifications and audit) |
| `keycloak`     | Keycloak             |


---

## Kubernetes Deployment

The platform includes Helm charts for Kubernetes deployment.

### Chart Structure

```
helm/
├── charts/
│   ├── app/
│   └── web/
└── workflow-platform/          # Umbrella chart
    ├── Chart.yaml
    └── values-local.yaml
```

### Deploying

```bash
# Update dependencies (pulls bitnami charts for PG and Keycloak)
helm dependency update helm/workflow-platform/

# Install
helm install wfp helm/workflow-platform/ \
  -f helm/workflow-platform/values-local.yaml

# Upgrade
helm upgrade wfp helm/workflow-platform/ \
  -f helm/workflow-platform/values-local.yaml
```

### Configuration

Override values in `values-local.yaml` or pass `--set` flags:

```yaml
# Example: override image tag
app:
  image:
    tag: "latest"

# Example: override database host
global:
  postgresql:
    host: my-pg-host.example.com
```

---

## Troubleshooting

### Common Issues

| Symptom | Cause | Fix |
|---------|-------|-----|
| Service fails to start with `DataSource` error | Missing database schema | Run `docker/init-db.sql` against PostgreSQL |
| Duplicate `@FilterDef` error | An entity declares `@FilterDef(name = "tenantFilter")` | The filter is defined once in `entity/package-info.java`; entities use `@Filter` only |
| JWT validation fails | Keycloak not reachable | Check Keycloak is running and `issuer-uri` is correct |
| Frontend shows "Loading..." | API calls failing | Check browser console for errors; verify app is running |
| Port 5432 conflict | Local PostgreSQL running | Docker maps PG to port 5433 to avoid conflicts |
| `gradlew` permission denied | File not executable | Run `git update-index --chmod=+x gradlew` |
| Flowable + H2 test failures | Wrong H2 mode | Use `MODE=LEGACY` in JDBC URL, not `MODE=PostgreSQL` |

### Health Checks

Verify all services are healthy:

```bash
curl http://localhost:8081/actuator/health  # app
```

### Useful Commands

```bash
# Get a JWT token
curl -s -X POST 'http://localhost:8180/realms/workflow-platform/protocol/openid-connect/token' \
  -d 'grant_type=password&client_id=wfp-web&username=admin-a&password=password' \
  | jq .access_token -r

# Deploy a BPMN process
curl -X POST http://localhost:8081/api/workflow/deployments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"name":"My Process","bpmnXml":"<xml>..."}'

# List a project's items
curl "http://localhost:8081/api/items?project=PROJ" \
  -H "Authorization: Bearer $TOKEN"

# View audit log
curl http://localhost:8081/api/audit \
  -H "Authorization: Bearer $TOKEN"
```
