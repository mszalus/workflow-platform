# C4 Level 4 — Deployment Diagrams

Deployment topologies: Docker Compose (local dev), Kubernetes with Helm, and GCP (frozen, not maintained).

## Docker Compose Deployment

Local development stack — 8 containers on a single Docker host.

```mermaid
architecture-beta
    group dockerHost(cloud)[Docker Host]

    group infra(server)[Infrastructure] in dockerHost
        service postgres(database)[PostgreSQL 16] in infra
        service keycloak(server)[Keycloak 26] in infra

    group observability(server)[Observability] in dockerHost
        service otel(server)[OTel Collector] in observability
        service tempo(database)[Tempo] in observability
        service prometheus(database)[Prometheus] in observability
        service grafana(server)[Grafana] in observability

    group backends(server)[Backend Services] in dockerHost
        service workflow(server)[App :8081] in backends

    group frontends(server)[Frontends] in dockerHost
        service web(server)[Tracker app :5175] in frontends

    web:R --> L:workflow
    workflow:R --> L:keycloak
    keycloak:R --> L:postgres
    workflow:B --> T:otel
    otel:R --> L:tempo
    grafana:L --> R:tempo
    grafana:R --> L:prometheus
```

### Docker Compose — Port Mapping & Dependencies

| Container | Image | Host Port | Container Port | Depends On |
|-----------|-------|-----------|---------------|------------|
| `wfp-postgres` | postgres:16-alpine | 5433 | 5432 | - |
| `wfp-keycloak` | quay.io/keycloak/keycloak:26.8.2 | 8180 | 8080 | postgres (healthy) |
| `wfp-tempo` | grafana/tempo:2.6.1 | 3200 | 3200 | - |
| `wfp-otel-collector` | otel/opentelemetry-collector-contrib:0.113.0 | 4317, 4318, 8888 | 4317, 4318, 8888 | tempo (started) |
| `wfp-prometheus` | prom/prometheus:v2.55.1 | 9090 | 9090 | - |
| `wfp-grafana` | grafana/grafana:11.3.2 | 3000 | 3000 | prometheus, tempo (started) |
| `wfp-app` | wfp/app | 8081 | 8081 | postgres (healthy), keycloak, otel-collector (started) |
| `wfp-web` | wfp/web | 5175 | 8080 | app (started) |

### Startup Order

```mermaid
flowchart LR
    PG[PostgreSQL] --> KC[Keycloak]
    PG --> WF[App]
    KC --> WF
    TEMPO[Tempo] --> OTEL[OTel Collector]
    OTEL --> WF
    WF --> WEB[Tracker app]
    TEMPO --> GRAF[Grafana]
    PROM[Prometheus] --> GRAF
```

### Database Schemas

Single PostgreSQL instance with 2 schemas:

```mermaid
flowchart TD
    subgraph "PostgreSQL (wfp database)"
        KS["keycloak schema<br/>Keycloak managed tables"]
        WS["workflow schema<br/>wf_comments,<br/>field_schema, field_option, notification, audit_entry<br/>+ Flowable ACT_* tables"]
    end

    KC[Keycloak] --> KS
    WF[App] --> WS
```

### Network Topology (Docker)

```mermaid
flowchart TD
    Browser["Browser"]

    Browser -->|":5175"| WEB["Tracker app<br/>(nginx)"]
    Browser -->|":8180"| KC["Keycloak"]

    WEB -->|"/api/* proxy"| WF["App :8081"]


    WF -.->|"JWK Set"| KC

    WF --> PG["PostgreSQL :5432"]
    KC --> PG


    style Browser fill:#f9f,stroke:#333
    style PG fill:#336,stroke:#fff,color:#fff
    style KC fill:#6a3,stroke:#fff,color:#fff
```

---

## GCP Deployment

> **Frozen, not maintained.** See [gcp-deployment.md](../design/gcp-deployment.md) for the GCP design.

Single Compute Engine VM running the same Docker Compose stack.

```mermaid
flowchart TD
    subgraph "GCP Project"
        subgraph "Artifact Registry"
            AR["us-central1-docker.pkg.dev<br/>/PROJECT_ID/wfp-images<br/>7 Docker images"]
        end

        subgraph "Compute Engine"
            subgraph "e2-medium VM (2 vCPU, 4GB)"
                DC["Docker Compose<br/>(same 10 containers as local)"]
            end
        end

        FW["Firewall Rule: allow-wfp<br/>Ports: 5175, 8180"]
        CS["Cloud Scheduler<br/>Auto-stop VM at midnight UTC"]
    end

    Internet["Internet"] -->|"Allowed ports"| FW
    FW --> DC
    CS -.->|"Stop VM"| DC
    AR -.->|"Pull images"| DC
```

### GCP Configuration

| Resource | Spec | Notes |
|----------|------|-------|
| VM Instance | `e2-medium` (2 vCPU, 4GB) | Min viable for 10 containers; e2-small causes OOM |
| Disk | 30 GB `pd-standard` | OS + Docker images + data |
| Region | `us-central1-a` | - |
| Firewall | Ports 5173, 5174, 8180 | Tag: `wfp-server` |
| Auto-stop | Cloud Scheduler at midnight UTC | Cost savings (~$1/month when stopped) |
| Running cost | ~$25/month | e2-medium on-demand |

### GCP-Specific Overrides

| Config | Local Value | GCP Value |
|--------|------------|-----------|
| JWT Issuer URI | `http://localhost:8180/...` | `http://{EXTERNAL_IP}:8180/...` |
| Keycloak `KC_HOSTNAME` | `localhost` | `{EXTERNAL_IP}` |
| Frontend `VITE_KEYCLOAK_URL` | `http://localhost:8180` | `http://{EXTERNAL_IP}:8180` |

---

## Kubernetes Deployment (Helm)

Umbrella Helm chart with 5 dependencies: our own `app`, `web` and `otel-collector` charts, plus Bitnami PostgreSQL and Keycloak. Supports local (minikube) and GCP profiles.

> **Frozen, not maintained.** This applies to the GCP parts of this section: Cloud SQL, the GCP profile and the GCP resource allocation. See [gcp-deployment.md](../design/gcp-deployment.md) for the GCP design.

```mermaid
flowchart TD
    subgraph "Kubernetes Cluster"
        subgraph "Ingress"
            ING["Ingress Controller"]
        end

        subgraph "Application Pods"
            WF["App<br/>2-5 replicas (HPA)"]
            WEB["Tracker app<br/>2 replicas"]
        end

        subgraph "Infrastructure (local only)"
            PG["PostgreSQL<br/>(Bitnami chart)"]
            KC["Keycloak<br/>(Bitnami chart)"]
        end

        subgraph "GCP Managed Services"
            CSQL["Cloud SQL Proxy"]
        end
    end

    ING --> WEB
    WEB --> WF
    WF --> PG
    WF -.-> CSQL

    style CSQL fill:#4285f4,stroke:#fff,color:#fff
```

### Helm Values Profiles

| Profile | File | Infra Charts | Replicas | Autoscaling |
|---------|------|-------------|----------|-------------|
| Local | `values-local.yaml` | Enabled (Bitnami PG, KC) | 1 each | No |
| GCP (frozen) | `values-gcp.yaml` | Disabled (managed services) | 2+ each | Yes (HPA) |

### Resource Allocation (GCP, frozen)

| Service | CPU Request | CPU Limit | Memory Request | Memory Limit | Min/Max Replicas |
|---------|------------|-----------|---------------|-------------|-----------------|
| App | 500m | 1000m | 512Mi | 1Gi | 2 / 5 |
| Tracker app | 50m | 200m | 64Mi | 128Mi | 2 / - |

## Notes for Editors

- **Adding a new service to Docker Compose**: Add the service definition to `docker/docker-compose.yml`, create its Dockerfile, and add the schema to `docker/init-db.sql` if it needs a database.
- **Adding a new service to Helm**: Create a sub-chart under `helm/charts/`, add it as a dependency in `helm/workflow-platform/Chart.yaml`, and add its configuration to `values-local.yaml`. `values-gcp.yaml` is frozen.
- **Switching GCP from VM to GKE** (once GCP is unfrozen): Replace the Compute Engine section with a GKE cluster, use the Helm chart for deployment, and switch to Cloud SQL (via proxy).
- **Adding a CDN or Load Balancer**: Insert it before the frontend containers in the network topology diagram.
