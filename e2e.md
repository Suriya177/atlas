# atlas v0.0: the whole project in one file

This file explains atlas from end to end, for anyone new to the project. It describes version **v0.0**, dated 25 December 2026. The version is recorded in [`VERSION`](VERSION).

**Contents:** [1 Read this first](#1-read-this-first) · [2 What atlas is](#2-what-atlas-is) · [3 Architecture](#3-architecture) · [4 Repository map](#4-repository-map) · [5 Services](#5-services) · [6 API](#6-api) · [7 Data](#7-data) · [8 Main flows](#8-main-flows) · [9 Frontend](#9-frontend) · [10 AWS infrastructure](#10-aws-infrastructure) · [11 Kubernetes](#11-kubernetes) · [12 Pipelines and releases](#12-pipelines-and-releases) · [13 Security](#13-security) · [14 Scaling](#14-scaling) · [15 Failures, alerts and recovery](#15-failures-alerts-and-recovery) · [16 3D site](#16-3d-site) · [17 Run and check it](#17-run-and-check-it) · [18 Decisions](#18-decisions) · [19 Status and known gaps](#19-status-and-known-gaps) · [20 How to make common changes](#20-how-to-make-common-changes)

## 1. Read this first

1. **atlas is code only.** It has never been deployed to AWS and isn't meant to be. Never run `terraform apply`, and never point it at a real account.
2. **All performance, capacity and recovery figures are untested design estimates.** Don't describe them as results.
3. **Placeholders are deliberate:** `example.com`, `gitlab.example.com`, account ID `111122223333`, values containing `REPLACE`, and image digests made of zeros. Never replace them with real values in Git.
4. **Never commit secrets or personal data.** Test data must be made up.
5. **Commit and push only when the project owner asks.**
6. **If documents disagree,** [`docs/decisions.md`](docs/decisions.md) wins. For what the software does today, the code wins. This file is a summary, so update it when either changes.

## 2. What atlas is

A small online shop designed to run on AWS, built to show DevOps practice: infrastructure as code, Kubernetes, GitOps, scaling, security and operations.

| Included | Not included |
|---|---|
| Sign-up and sign-in, profiles, product browsing, stock reservation, orders, email and SMS notifications | Payments, server-side cart, full-text search, shipping integration, admin screens, running in several regions |

There is no payment step, so an order is confirmed as soon as its stock is reserved. Admin actions exist only in the API.

**Design target**

| Measure | Value |
|---|---|
| Registered users | 1,000,000 |
| Daily active users | 100,000 |
| Requests per day | 5,000,000 |
| Average, peak and maximum design rate | 58, 600 and 2,000 requests a second |
| API availability | 99.9% over 30 days |
| Product reads | 95% within 200 ms |
| Creating an order | 95% within 800 ms |
| Order email handed to SES | 99% within 5 minutes |

**Technology**

| Area | Used |
|---|---|
| Services | Node.js 26, TypeScript, Fastify, Zod, `pg` |
| Frontend | React 19, Vite 8, React Router 7 |
| Data | Aurora PostgreSQL 17 through RDS Proxy; ElastiCache for Valkey 9.1 |
| Messaging | SNS, SQS, SES |
| Identity | Amazon Cognito |
| Platform | EKS (Kubernetes 1.36), Karpenter 1.16, KEDA 2.21, AWS Load Balancer Controller 3.8 |
| Infrastructure code | Terraform 1.17, AWS provider 6.x |
| Delivery | Self-managed GitLab CI, Argo CD 3.6, Helm |
| Monitoring | Prometheus, Grafana, CloudWatch, Fluent Bit |
| 3D site | React 19, Three.js, React Three Fiber |

[`docs/versions.md`](docs/versions.md) has the sources for these versions and a list of facts nobody has verified.

## 3. Architecture

```mermaid
flowchart TB
  browser["Browser"]
  cognito["Cognito"]
  subgraph edge["AWS edge"]
    cf["WAF and CloudFront"]
  end
  s3["S3 frontend bucket"]
  subgraph vpc["VPC, 3 Availability Zones"]
    alb["WAF and load balancer"]
    subgraph eks["EKS cluster"]
      user["user-service"]
      catalog["catalog-service"]
      order["order-service"]
      relay["outbox-relay"]
      worker["notification-worker"]
    end
    proxy["RDS Proxy"]
    db[("Aurora PostgreSQL")]
    cache[("Valkey")]
  end
  topic["SNS topic"]
  queue["SQS queue"]
  dlq["Dead-letter queue"]
  ses["SES and SNS SMS"]

  browser -->|"sign in"| cognito
  browser -->|"app.example.com"| cf --> s3
  browser -->|"api.example.com"| alb
  alb --> user & catalog & order
  order -->|"reserve stock"| catalog
  catalog --> cache
  user & catalog & order & relay & worker --> proxy --> db
  relay --> topic --> queue --> worker
  queue -. "5 failed receives" .-> dlq
  worker -->|"contact details"| user
  worker --> ses
```

The main ideas:

- **The frontend and API are separate.** Static files come from CloudFront. API calls go straight to a public load balancer, so the browser needs CORS.
- **Services check sign-in tokens themselves,** so normal requests never wait for Cognito.
- **The database is the only record of truth.** The cache can be lost at any time without losing data.
- **Notifications are separate from ordering.** If email is down, customers can still order.
- **Git describes what runs.** Argo CD pulls changes from Git, so the pipeline has no access to the clusters.

## 4. Repository map

| Path | Contents |
|---|---|
| [`docs/`](docs/system-design.md) | Design documents and [`runbooks/`](docs/runbooks/README.md) |
| [`infra/`](infra/README.md) | Terraform: `bootstrap/`, `environments/{shared,dev,staging,prod}/`, `modules/`, `validate.sh` |
| `services/` | npm workspace with four services, `shared/`, `migrate/`, `openapi/` and one `Dockerfile` for all images |
| `frontend/` | The shop |
| [`deploy/`](deploy/README.md) | Helm charts, Argo CD applications, settings for each environment, alert rules and dashboards |
| [`ci/`](ci/README.md) | GitLab CI jobs, included by `.gitlab-ci.yml` |
| [`tests/`](tests/README.md) | Docker Compose setup, local stand-ins for AWS, test data and a k6 load script |
| [`site/`](site/README.md) | 3D site that explains and simulates the system |

**Which document to open**

| For | Read |
|---|---|
| Diagrams and component behaviour | [`docs/system-design.md`](docs/system-design.md) |
| Why something was chosen | [`docs/decisions.md`](docs/decisions.md) |
| Tables, endpoints and events | [`docs/data-and-api.md`](docs/data-and-api.md) and `services/openapi/*.yaml` |
| Sizing calculations | [`docs/capacity.md`](docs/capacity.md) |
| Threats and controls | [`docs/security.md`](docs/security.md) |
| Objectives, alerts and recovery | [`docs/reliability.md`](docs/reliability.md) |
| What drives the bill (no prices) | [`docs/cost.md`](docs/cost.md) |
| What is finished and what is unchecked | [`docs/phase-plan.md`](docs/phase-plan.md) |

## 5. Services

Five workloads run from four images. A fifth image, `db-migrate`, runs database migrations.

| Workload | Job | Database user | Calls |
|---|---|---|---|
| `user-service` | Profiles, contact details, notification choices | `atlas_users` | Cognito |
| `catalog-service` | Products, stock, reservations | `atlas_catalog` | Valkey |
| `order-service` | Orders, plus the reconciler that finishes interrupted ones | `atlas_orders` | catalog-service |
| `outbox-relay` | Publishes order events. Runs `dist/relay.js` from the order-service image | `atlas_orders` | SNS |
| `notification-worker` | Reads the queue and sends messages | `atlas_notifications` | user-service, SQS, SES, SNS SMS |

**Every service has:**

- **Port 8080** for the public API (API services only) and **port 8081** for internal routes, `/healthz`, `/readyz` and `/metrics`. The load balancer sends user traffic only to 8080.
- JSON logs without tokens or contact details, and a `traceparent` header passed between services.
- A clean shutdown. API services keep serving for 15 seconds after `SIGTERM`, then finish open requests.

**Key source files**

| File | Purpose |
|---|---|
| `services/shared/src/auth.ts` | Checks Cognito access tokens |
| `services/shared/src/service-token.ts` | Checks tokens between services |
| `services/shared/src/db.ts` | Database pool, IAM sign-in and transactions |
| `services/shared/src/resilience.ts` | `Limiter` (returns 503 when full), `retry` and `loop` |
| `services/shared/src/http.ts` | Public and internal servers, errors and metrics |
| `services/catalog-service/src/cache.ts` | Valkey reads, with fallback to the database |
| `services/catalog-service/src/reservations.ts` | Reserving and releasing stock |
| `services/order-service/src/orders.ts` | Placing, settling and cancelling orders |
| `services/order-service/src/reconciler.ts` | Finishes orders left `PENDING` and releases stock |
| `services/order-service/src/relay.ts` | Outbox relay |
| `services/notification-worker/src/process.ts` | Decides what to send and prevents repeats |
| `services/migrate/sql/migrations/` | Database tables |

**Settings (environment variables)**

| Group | Variables (default in brackets) |
|---|---|
| All | `PUBLIC_PORT` (8080), `INTERNAL_PORT` (8081), `LOG_LEVEL` (info), `SHUTDOWN_DELAY_MS` (15000) |
| Database | `DB_HOST`, `DB_USER`, `DB_NAME` (atlas), `DB_PORT` (5432), `DB_AUTH` (`password` or `iam`), `DB_PASSWORD`, `DB_SSL`, `DB_POOL_MAX` (10), `AWS_REGION` for IAM sign-in |
| User tokens | `JWT_ISSUER`, `JWT_CLIENT_ID`, `JWT_JWKS_URL`, `CORS_ORIGIN` |
| Tokens between services | `SERVICE_TOKEN_ISSUER`, `SERVICE_TOKEN_JWKS_URL`, `POD_NAMESPACE` (atlas) |
| user-service | `IDENTITY_PROVIDER` (`cognito` or `local`), `COGNITO_USER_POOL_ID`, `LOCAL_IDENTITY_URL` |
| catalog-service | `DB_READ_HOST`, `VALKEY_HOST`, `VALKEY_PORT` (6379), `VALKEY_AUTH`, `VALKEY_USER`, `VALKEY_PASSWORD`, `VALKEY_TLS`, `VALKEY_TIMEOUT_MS` (50), `VALKEY_REPLICATION_GROUP_ID` |
| order-service | `CATALOG_URL`, `CATALOG_TOKEN_FILE`, `RECONCILE_INTERVAL_MS` (10000) |
| outbox-relay | `ORDER_EVENTS_TOPIC_ARN`, `RELAY_IDLE_MS` (1000) |
| notification-worker | `NOTIFICATIONS_QUEUE_URL`, `USER_SERVICE_URL`, `USER_TOKEN_FILE`, `EMAIL_FROM`, `SES_CONFIGURATION_SET`, `MESSAGE_TRANSPORT` (`aws` or `smtp`), `SMTP_HOST`, `SMTP_PORT` (1025), `SMS_DAILY_LIMIT` (5), `WORKER_BATCH_SIZE` (10) |

## 6. API

Base address: `https://api.example.com`. *User* means a valid access token. *Admin* also needs the Cognito `admin` group.

| Endpoint | Service | Who | Purpose |
|---|---|---|---|
| `GET /v1/me` | user | User | Read profile |
| `PUT /v1/me` | user | User | Create the profile on first sign-in, or change preferences |
| `DELETE /v1/me` | user | User | Delete the account |
| `GET /v1/products` | catalog | Anyone | List products (`category`, `cursor`, `limit`) |
| `GET /v1/products/{id}` | catalog | Anyone | Read a product |
| `POST /v1/products` | catalog | Admin | Create a product |
| `PATCH /v1/products/{id}` | catalog | Admin | Edit a product or its stock |
| `POST /v1/orders` | order | User | Place an order; needs an `Idempotency-Key` header |
| `GET /v1/orders` | order | User | List own orders |
| `GET /v1/orders/{id}` | order | User | Read own order |
| `POST /v1/orders/{id}/cancel` | order | User | Cancel a confirmed order |
| `PATCH /v1/orders/{id}/status` | order | Admin | Mark as shipped or delivered |

**Internal only, on port 8081:** `POST /internal/reservations` and `POST /internal/reservations/{orderId}/release` on catalog-service, called by order-service. `GET /internal/users/{id}/contact` on user-service, called by notification-worker.

**Rules**

- Errors use `application/problem+json` with a stable `code`.
- Lists use cursors: 20 items by default, 100 at most.
- Reading someone else's order returns `404`, which doesn't reveal that it exists.
- Responses to `POST /v1/orders`: `201` confirmed, `202` still pending, `409` out of stock, `422` invalid items or a reused key with a different body, `503` overloaded.

## 7. Data

One Aurora database, `atlas`, with a schema for each service. A service can use only its own schema. Joins and foreign keys across schemas are not allowed.

| Table | Holds |
|---|---|
| `users.profile` | Email, phone and notification choices. `cognito_sub` is the user ID used everywhere else |
| `catalog.product` | Product, price and `available` stock, which can never go below 0 |
| `catalog.reservation`, `catalog.reservation_item` | Stock held for an order: `RESERVED` or `RELEASED` |
| `orders.order`, `orders.item` | Orders, with product names and prices copied at purchase |
| `orders.outbox` | Events waiting to be published |
| `notifications.delivery` | What was sent, for each event and channel |

- IDs are UUIDv7, created by the application.
- Money is a whole number in the smallest unit, such as cents. Never use decimals.
- **RDS Proxy limits the SQL you can use.** Don't use session-level `SET`, SQL `PREPARE`, temporary tables, `LISTEN` or session advisory locks. Use `SET LOCAL` in a transaction and always write the schema name.
- Migrations connect directly to the writer, not through the proxy.
- Migrations must also work with the previous version of the code, because both run during a release.
- Published events are kept for 7 days and delivery records for 90 days.

**Order states**

```mermaid
stateDiagram-v2
  [*] --> PENDING
  PENDING --> CONFIRMED: stock reserved
  PENDING --> REJECTED: out of stock or invalid items
  PENDING --> CANCELLED: unresolved after 15 minutes
  CONFIRMED --> CANCELLED: customer cancels
  CONFIRMED --> SHIPPED: admin
  SHIPPED --> DELIVERED: admin
```

**Events:** `order.confirmed`, `order.cancelled` and `order.shipped`, on the topic `atlas-<env>-order-events`. They carry IDs and the order total, never contact details.

## 8. Main flows

### Open the shop
1. Route 53 points `app.example.com` to CloudFront.
2. CloudFront returns its own copy, or reads the file from the private S3 bucket.
3. The app reads `/config.json` when it starts, so one build works in every environment.

### Sign in
1. The app sends the customer to Cognito's page, using the authorization code flow with PKCE.
2. Cognito returns a one-time code, which the app swaps for tokens. The access token lasts 60 minutes.
3. The app sends the access token with each API request, and the service checks it itself.
4. On first sign-in, the app calls `PUT /v1/me`. user-service reads the verified email from Cognito and creates the profile.

### View a product
1. catalog-service asks Valkey, waiting 50 ms at most.
2. If the product isn't there, it reads the database. Requests in one pod for the same product share one query.
3. Products are cached for 300 seconds and lists for 60, plus up to 10% random time so they don't all expire together.
4. Each pod allows 50 database reads at once. Beyond that it returns `503`, which protects ordering.

Displayed stock can be 5 minutes old. The real check happens when ordering.

### Place an order
1. The browser sends `POST /v1/orders` with a unique key.
2. order-service saves the order as `PENDING`. A repeated key returns the existing order.
3. It asks catalog-service to reserve the stock. That lowers the stock and records the reservation in one transaction.
4. **Reserved:** it saves the order as `CONFIRMED`, together with its event, and returns `201`.
5. **Out of stock:** the order becomes `REJECTED` and the customer gets `409`.
6. **No answer:** the customer gets `202`. The reconciler retries orders pending for more than 2 minutes. After 15 minutes it cancels them and releases any stock.

These rules keep the two services consistent, so preserve them:

- Reserving is safe to repeat, because it is recorded by order ID.
- Every status change checks the current status, so a request and the reconciler can't both decide.
- Releasing an unknown order records it as released, which blocks a reservation that arrives late.
- The order and its event are saved in one transaction (the outbox pattern).

### Send the order email
1. outbox-relay reads unpublished events and sends them to SNS. SNS passes them to SQS.
2. notification-worker takes a message and asks user-service for the contact details and choices.
3. It claims the event in `notifications.delivery`, which stops repeats, then sends the email through SES.
4. A message that fails five times moves to the dead-letter queue, where it stays for 14 days.

Events can arrive twice or out of order. A repeat email is still possible if the worker stops right after sending. This is an accepted risk.

## 9. Frontend

| Page | Path |
|---|---|
| Products and product details | `/`, `/products/:id` |
| Cart and checkout | `/cart`, `/checkout` |
| Orders | `/orders`, `/orders/:id` |
| Profile | `/profile` |
| Sign-in return | `/auth/callback` |

The cart lives only in the browser. Access tokens stay in memory and refresh tokens in session storage. `frontend/src/api.ts` holds the API calls and `frontend/src/auth.ts` the sign-in.

## 10. AWS infrastructure

Everything is Terraform, in `ap-south-1` (Mumbai) and one shared AWS account. Names start with `atlas-<env>`.

**Apply order, if it were ever deployed:** `infra/bootstrap`, then `infra/environments/shared`, then an environment. Each environment calls `infra/modules/platform`, which combines the other modules.

| Module | Creates |
|---|---|
| `network` | VPC, subnets, NAT, endpoints, flow logs |
| `eks` | Cluster, system nodes, add-ons, administrator access |
| `cluster-controllers` | AWS access for Karpenter, the load balancer controller, External Secrets, Fluent Bit and Grafana |
| `service-roles`, `pod-role` | One AWS role for each workload |
| `data` | Aurora, RDS Proxy, Valkey |
| `messaging`, `email` | SNS topic, SQS queues, SES domain |
| `auth` | Cognito |
| `edge` | Certificates, WAF, frontend bucket, CloudFront |
| `alarms` | CloudWatch alarms and the alert topic |
| `backup` | Daily database copy to `ap-south-2` (prod only) |
| `gitlab-runner` | Runner host inside the VPC |

`environments/shared` holds the DNS zone, image repositories, CloudTrail and GuardDuty.

| Setting | dev | staging | prod |
|---|---|---|---|
| Domain | `dev.example.com` | `staging.example.com` | `example.com` |
| VPC | 10.0.0.0/16 | 10.10.0.0/16 | 10.20.0.0/16 |
| NAT gateways | 1 | 1 | 3 |
| System nodes | 2 to 3 `t4g.large` | 2 to 4 `t4g.large` | 3 to 6 `m7g.xlarge` |
| Aurora instances | 1 `db.t4g.medium` | 2 `db.t4g.large` | 2 `db.r7g.xlarge`, up to 3 readers |
| Valkey | 1 `cache.t4g.micro` | 2 `cache.t4g.small` | 2 `cache.r7g.large` |
| Database backups | 1 day | 7 days | 35 days |
| Deletion protection | No | No | Yes |

**Network:** each zone has three subnets. The load balancer and NAT are in the public one, nodes and pods in the private app one, and databases in a data one with no internet route. The Kubernetes API is private. Engineers reach it by port forwarding through the runner host with Session Manager.

## 11. Kubernetes

| Path in `deploy/` | Purpose |
|---|---|
| `charts/service/` | One chart used by every workload |
| `charts/app-base/` | API Ingress and the migration Job |
| `charts/cluster-config/` | Namespaces, default network block, secret store, Karpenter pools |
| `charts/argocd-apps/` | All Argo CD applications |
| `services/<name>.yaml` | Workload settings shared by all environments |
| `environments/<env>/env.yaml` | Addresses and ARNs from Terraform |
| `environments/<env>/images.yaml` | The exact image digests to run |
| `environments/<env>/services/` | Pod limits for that environment |
| `platform/`, `monitoring/` | Settings for third-party charts, alert rules and dashboards |

- Argo CD installs in this order: projects, controllers, `cluster-config`, monitoring, then the `atlas` application.
- Migrations run first in each `atlas` sync. If they fail, no service changes.
- The first sync fails until the database users exist. An engineer creates them once with `deploy/bootstrap/db-bootstrap.yaml`.
- Application pods run on Karpenter nodes, in the `atlas` namespace. In prod, API pods use On-Demand servers and the worker prefers Spot.

## 12. Pipelines and releases

`.gitlab-ci.yml` includes the files in `ci/`. The atlas folder must be the root of its own GitLab project.

| Stage | Jobs |
|---|---|
| checks | Builds, unit tests, Terraform checks, Helm checks, and scans for secrets, dependencies and settings |
| plan | `terraform plan` for each environment. **There is no apply job** |
| build, scan | Build images for Arm64 and x86-64, push to ECR, scan |
| release | Write the new digests for dev; publish the frontend |
| promote | Open merge requests that copy digests to staging, then prod |

**A release:** merge a change, run `image-push`, then `bump-dev`. Argo CD updates dev. Run `promote-staging` and merge its request, then do the same with `promote-prod`. The same image is used everywhere. To roll back, revert the change to `images.yaml` in Git.

**Safety switches:** jobs that change AWS or Git don't exist until a variable is `true`, and then need a manual click: `ATLAS_ENABLE_IMAGE_PUSH`, `ATLAS_ENABLE_GIT_PUSH` and `ATLAS_ENABLE_FRONTEND_DEPLOY`. `ATLAS_ENABLE_PLAN` adds the read-only plan jobs. [`ci/README.md`](ci/README.md) lists the other variables.

## 13. Security

| Area | Approach |
|---|---|
| Customers | Cognito with PKCE. The user ID always comes from the token, never from the request |
| Between services | Network policies allow only named callers, and each call carries a short-lived Kubernetes token |
| AWS access | One role for each workload through EKS Pod Identity. No stored AWS keys |
| Database | Services sign in with short-lived IAM tokens and have no passwords |
| Firewall | 2,000 requests per IP in 5 minutes, and 100 new orders. AWS managed rules only count matches for now |
| Pods | Not root, read-only file system, `restricted` profile, network blocked by default |
| Encryption | KMS for stored data and TLS for connections, except inside the VPC from the load balancer to pods and between pods |
| Images | Deployed by digest, scanned, and tags can't be changed |
| Personal data | Never in logs or events. Deleting an account erases contact details; past orders keep the address |

## 14. Scaling

| Part | Scales with | Prod range |
|---|---|---|
| catalog-service | HPA at 60% CPU | 6 to 40 pods |
| order-service | HPA at 60% CPU | 3 to 15 pods |
| user-service | HPA at 60% CPU | 3 to 12 pods |
| notification-worker | KEDA, one pod for every 100 waiting messages | 2 to 20 pods |
| outbox-relay | Fixed | 2 pods |
| Servers | Karpenter, when pods don't fit | Up to 80 vCPU |
| Database readers | Reader CPU | Up to 3 |

**Assumptions behind these limits:** one pod handles 100 requests a second at 60% CPU, 9 in 10 product reads come from the cache, and traffic is 80% catalog, 12% orders and 8% user. At 2,000 requests a second that needs about 16 catalog pods and 1,100 database queries a second.

The minimum pods can't handle 2,000 requests a second. Raise them before a planned sale, because new pods and servers take time to start.

## 15. Failures, alerts and recovery

| If this fails | Then |
|---|---|
| One zone | The other two carry on. Aurora may move its writer (target: 2 minutes) |
| Valkey | Browsing slows down and the database does more work |
| catalog-service | Browsing stops. New orders wait as `PENDING` |
| user-service | Profiles fail. Emails wait and retry |
| SNS, SQS or SES | Emails are late. Ordering still works |
| Cognito | Nobody can sign in, but current tokens work until they expire |
| A bad release | The rollout stops when new pods aren't ready. Revert in Git |
| The whole region | Full outage. Recovery is manual and not fully built |

**Urgent alerts, each with a [runbook](docs/runbooks/README.md):** `ErrorBudgetBurnFast`, `OutboxDelayed`, `OutboxMetricMissing`, `PendingOrdersStuck`, `PendingOrdersMetricMissing`, and SES bounce or complaint rates. **Less urgent:** slow orders, scaling limit reached, late queue, messages in a dead-letter queue, database CPU, and pinned connections.

Prometheus rules are in `deploy/monitoring/rules/atlas.yaml`. CloudWatch alarms, which still work when the cluster is down, are in `infra/modules/alarms/`.

| Recovery target | Data lost | Time |
|---|---|---|
| Lost zone | None | 5 minutes |
| Accidental data change | About 5 minutes | 2 hours |
| Lost cluster | None | 2 hours |
| Lost region | Up to 24 hours | 8 to 12 hours, without Cognito |

## 16. 3D site

`site/` is a separate static site with a dark green 3D view of the system. Visitors can follow six requests from start to response, raise the traffic, and switch off a zone or the cache.

| File | Purpose |
|---|---|
| `site/src/sim.ts` | Simulation of scaling, the queue and failures |
| `site/src/data/traces.ts` | Steps of each request |
| `site/src/data/stations.ts` | Position, name and text of each part |
| `site/src/scene/Models.tsx` | 3D models |

It never contacts the real services. Most of its numbers come from `docs/capacity.md`. The step times, start-up times and failover time are guesses made for the display.

## 17. Run and check it

```bash
# The whole shop in Docker, from the atlas folder
docker compose -f tests/docker-compose.yml up --build

# Service unit tests (needs Node.js 26)
cd services && npm ci && npm run build && npm test

# Frontend build
cd frontend && npm ci && npm run build

# Terraform checks (needs Terraform 1.17 and Docker, but no AWS account)
cd infra && ./validate.sh

# 3D site at http://localhost:3100
cd site && npm install && npm run dev
```

Run each block from the atlas folder.

| Local address | What |
|---|---|
| http://localhost:3000 | Shop. Choose a test user; there is no password |
| http://localhost:8080 | API |
| http://localhost:8025 | Captured emails and texts |
| http://localhost:9000 | Stand-in for Cognito |

Locally, PostgreSQL and Valkey run in containers, Moto replaces SNS and SQS, Mailpit replaces SES and SMS, and nginx replaces CloudFront and the load balancer.

## 18. Decisions

| # | Decision | Main reason |
|---:|---|---|
| 1 | EKS | Shows Kubernetes skills. ECS would be simpler |
| 2 | One region, three zones | Survives a lost zone at a reasonable cost |
| 3 | Separate Terraform root for each environment | Limits the damage of a mistake |
| 4 | GitLab CI builds, Argo CD deploys | The pipeline needs no cluster access |
| 5 | HPA, KEDA and Karpenter | Each part scales on a signal that suits it |
| 6 | Aurora PostgreSQL with RDS Proxy | Reliable transactions and shared connections |
| 7 | Valkey only as a cache | Losing it loses no data |
| 8 | SNS and SQS | Nothing to operate, and bursts are absorbed |
| 9 | Cognito | No passwords stored in this project |
| 10 | S3 and CloudFront frontend | No servers |
| 11 | CloudWatch, Prometheus and Grafana | Visible as code, plus alarms outside the cluster |
| 12 | API directly behind the load balancer | Simple to follow |
| 13 | One database, one schema for each service | Clear ownership without several clusters |
| 14 | Transactional outbox | A confirmed order can't lose its event |
| 15 | Reserve stock while the customer waits | Immediate answer, and nothing is oversold |
| 16 | EKS Pod Identity | No stored keys |
| 17 | Kubernetes 1.36, not 1.37 | KEDA hasn't been tested on 1.37 |
| 18 | One AWS account | Simpler, but weaker separation of prod |
| 19 | Self-managed GitLab, one runner in each VPC | AWS doesn't need to reach GitLab |
| 20 | Rootless BuildKit | No privileged containers |

[`docs/decisions.md`](docs/decisions.md) gives the pros, cons and rejected options.

## 19. Status and known gaps

**Written:** every phase, 0 to 6.

| Part | Checked | Not checked |
|---|---|---|
| Terraform | Format, lint, security scan and mocked tests after phase 2. dev and prod validated after later changes | Any real plan or apply. The full check script since phase 5, and staging since then |
| Services and frontend | Type checks, builds and 10 unit tests. The service images built in phase 3 | The full Docker setup has never been started. There are no integration tests. The `Dockerfile` has changed since the images were built |
| Kubernetes | Charts lint and render for all environments | Any cluster. Values for third-party charts |
| Pipelines | YAML is valid | Never run on GitLab |
| Monitoring and runbooks | Alert rules pass `promtool` | Dashboards never loaded, runbooks never followed |
| 3D site | Build, traffic, failures and object clicks in a browser | Every request watched to the end |

**Known gaps**

- **SMS doesn't work with Cognito.** It needs a verified phone number, but nothing in the project verifies one. The code path exists.
- **Region recovery isn't complete.** The data copy exists, but no Terraform builds the second region. Cognito passwords can't be recovered.
- **There is no CloudWatch alarm for load balancer errors.** The error alert depends on Prometheus, which is down if the cluster is down.
- **The dev runner has a weaker sandbox** (`seccomp=unconfined`), which image builds need. Anyone who can open a merge request can use its AWS role.
- **All environments share one account.** A compromised load balancer controller in dev could change prod's firewall.
- **Firewall managed rules only count.** Someone must review the matches and switch them to block.
- **Elastic IPs:** the design uses 5, the whole default quota for a region.
- **Version labels:** the project is v0.0, but private `package.json` files say 1.0.0 and Helm charts say 0.1.0. Those numbers aren't used for releases.

## 20. How to make common changes

| To | Change |
|---|---|
| Add an endpoint | The service's `src/routes.ts`, its file in `services/openapi/`, and `docs/data-and-api.md`. A new path prefix also needs a route in `deploy/charts/app-base/templates/ingress.yaml` and `tests/nginx.conf` |
| Change a table | Add the next numbered file in `services/migrate/sql/migrations/`. Never edit an old one |
| Add a setting | Read it with `services/shared/src/config.ts`, then set it in `deploy/services/<name>.yaml` and `tests/docker-compose.yml` |
| Change pod limits | `deploy/environments/<env>/services/<name>.yaml` |
| Change server or database sizes | `infra/environments/<env>/main.tf` |
| Give a service more AWS access | `infra/modules/service-roles/main.tf`, with the fewest permissions possible |
| Let one service call another | `network.calls` and `tokens` for the caller and `network.callers` for the receiver in `deploy/services/`, plus the receiver's allowed list in its `src/main.ts` |
| Add an alert | `deploy/monitoring/rules/atlas.yaml`, plus a runbook if it is urgent |
| Add a service | A new workspace in `services/`, its lines in `services/Dockerfile`, a schema and database user, an AWS role, an ECR repository, files in `deploy/`, and the lists in `ci/images.yml` and `ci/promote.yml` |
| Change an earlier decision | Add a new record to `docs/decisions.md`, then update the documents it affects |

After a change, run the matching check from [section 17](#17-run-and-check-it), then update this file if a fact in it changed.
