# System design

The figures here are untested design estimates. [Capacity estimates](capacity.md) shows how they were derived.

## Scope

**Included:** sign-up and sign-in, user profiles, product browsing, stock reservation, order creation and tracking, and email and SMS notifications.

**Excluded:** payments, a server-side cart (the browser holds the cart), full-text search, shipping integration, multi-region operation, and an admin interface. Admin actions are API-only. An order is confirmed once its stock is reserved, because there is no payment step.

## Architecture

```mermaid
flowchart TB
  browser["Browser"]
  dns["Route 53"]
  cognito["Cognito user pool"]

  subgraph edge["AWS edge"]
    cfwaf["WAF"]
    cf["CloudFront"]
  end
  s3["S3 frontend bucket"]

  subgraph vpc["VPC, 3 Availability Zones"]
    albwaf["WAF"]
    alb["Application Load Balancer"]
    subgraph eks["EKS cluster"]
      user["user-service"]
      catalog["catalog-service"]
      order["order-service"]
      relay["outbox relay"]
      worker["notification-worker"]
    end
    proxy["RDS Proxy"]
    db[("Aurora PostgreSQL")]
    cache[("ElastiCache Valkey")]
  end

  topic["SNS topic: order events"]
  queue["SQS queue: notifications"]
  dlq["SQS dead-letter queue"]
  ses["SES email"]
  sms["SNS SMS"]

  browser -. "DNS lookup" .-> dns
  browser -->|"sign in"| cognito
  browser -->|"app.example.com"| cfwaf --> cf --> s3
  browser -->|"api.example.com"| albwaf --> alb
  alb --> user & catalog & order
  order -->|"reserve stock"| catalog
  catalog --> cache
  user & catalog & order & relay & worker --> proxy --> db
  relay --> topic --> queue --> worker
  queue -. "after 5 failed receives" .-> dlq
  worker -->|"get contact details"| user
  worker --> ses & sms
```

### Components

The 3D site can use these IDs as stable names.

| ID | Component | Responsibility | If it fails |
|---|---|---|---|
| `dns` | Route 53 | Resolves `app`, `api` and `auth` under `example.com` | New connections fail once cached DNS answers expire |
| `cdn` | CloudFront and WAF | Serves the frontend over TLS and filters requests | The frontend is unavailable to new visitors |
| `web` | S3 frontend bucket | Stores built frontend files; private | CloudFront serves only what it has cached |
| `auth` | Cognito | Holds credentials and issues tokens | Sign-in and refresh stop; valid access tokens still work |
| `alb` | ALB and WAF | Terminates TLS and routes API paths to pods | The API is unavailable |
| `user` | user-service | Profiles, contact details, notification preferences | Profile calls fail; notifications retry |
| `catalog` | catalog-service | Products, stock and reservations | Browsing fails; new orders stay `PENDING` |
| `order` | order-service | Orders and their state | Ordering fails; browsing continues |
| `relay` | Outbox relay | Publishes committed order events to SNS | Events wait in the database |
| `worker` | notification-worker | Consumes the queue and sends messages | Messages wait in SQS |
| `proxy` | RDS Proxy | Pools database connections | All database access fails |
| `db` | Aurora PostgreSQL | System of record | A reader is promoted; writes pause during failover |
| `cache` | ElastiCache for Valkey | Caches catalog reads | Reads go to the database, with a concurrency limit |
| `topic` | SNS topic | Distributes order events | Events wait in the outbox |
| `queue` | SQS queue and dead-letter queue | Buffers notification work | SNS retries delivery |
| `email`, `sms` | SES, SNS SMS | Deliver messages to users | The worker retries, then the message moves to the dead-letter queue |

The outbox relay is a second Deployment that uses the `order-service` image with a different start command. It is not a separate service.

## Network

```mermaid
flowchart TB
  internet(("Internet"))
  subgraph vpc["prod VPC 10.20.0.0/16"]
    igw["Internet gateway"]
    subgraph public["Public subnets, one per AZ"]
      alb["ALB"]
      nat["NAT gateway per AZ"]
    end
    subgraph app["Private app subnets, one per AZ"]
      nodes["EKS nodes and pods"]
      ep["Interface VPC endpoints"]
    end
    subgraph data["Private data subnets, one per AZ"]
      proxy["RDS Proxy"]
      db[("Aurora")]
      cache[("Valkey")]
    end
    s3ep["S3 gateway endpoint"]
  end
  aws["ECR, SQS, SNS, STS,<br/>Secrets Manager, CloudWatch Logs"]
  ext["Cognito, SES and other<br/>public endpoints"]

  internet --> igw -->|"443"| alb -->|"pod IP, 8080"| nodes
  nodes -->|"5432"| proxy -->|"5432"| db
  nodes -->|"6379 TLS"| cache
  nodes -->|"443"| ep --> aws
  nodes --> s3ep
  nodes -->|"443"| nat --> igw
  igw --> ext
```

| Subnet type | AZ a | AZ b | AZ c | Internet route |
|---|---|---|---|---|
| Public | 10.20.0.0/24 | 10.20.1.0/24 | 10.20.2.0/24 | Internet gateway |
| Private data | 10.20.10.0/24 | 10.20.11.0/24 | 10.20.12.0/24 | None |
| Private app | 10.20.32.0/19 | 10.20.64.0/19 | 10.20.96.0/19 | NAT gateway in the same AZ |

- The app subnets are large because the VPC CNI gives every pod a VPC address.
- dev uses `10.0.0.0/16` and staging uses `10.10.0.0/16`, with the same subnet offsets. Each has one NAT gateway; prod has three.
- The RDS Proxy default endpoint is provisioned in only two AZs. In prod, services use an additional read/write endpoint created across all three data subnets, plus a read-only endpoint.
- All environments share one AWS account in `ap-south-1` ([decision 18](decisions.md#18-one-aws-account-for-all-environments)). They share a state bucket, the ECR repositories and the `example.com` hosted zone, where dev and staging use names under `dev.example.com` and `staging.example.com`. The VPCs are not connected to each other.
- Each VPC has a GitLab runner host in its app subnets ([decision 19](decisions.md#19-self-managed-gitlab-with-a-runner-in-each-vpc)).

## Request flows

### Load the frontend

1. The browser resolves `app.example.com` to CloudFront.
2. CloudFront returns a cached file, or reads it from the private S3 bucket using origin access control.
3. Files with content hashes in their names are cached for a year. `index.html` is revalidated on every load, so a release takes effect without a full cache invalidation.
4. A CloudFront Function rewrites paths without a file extension to `/index.html`, which makes client-side routes work.

### Sign in

The frontend uses Cognito managed login at `auth.example.com` with the authorization code flow and PKCE. It sends the access token to the API as a bearer token. Each service validates the token locally against Cognito's cached public keys, so an ordinary API request makes no call to Cognito.

### Browse products

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as WAF and ALB
  participant C as catalog-service
  participant V as Valkey
  participant P as RDS Proxy
  participant D as Aurora reader
  B->>A: GET /v1/products/{id}
  A->>C: Forward to a pod IP
  C->>V: GET product key (50 ms timeout)
  alt Cache hit
    V-->>C: Product
  else Miss, error or timeout
    C->>P: SELECT product
    P->>D: Pooled connection
    D-->>C: Row (through the proxy)
    C->>V: SET with TTL
  end
  C-->>B: 200 with product
```

- Product details are cached for 300 seconds and lists for 60 seconds. Up to 10% random jitter is added so that keys do not expire together.
- Product writes delete the cached detail after the database commit. Lists expire by TTL.
- Within a pod, concurrent misses for one key share a single database query.
- Displayed availability can be up to 5 minutes out of date. The reservation step makes the authoritative stock check.

### Place an order

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant O as order-service
  participant C as catalog-service
  participant D as Aurora
  B->>O: POST /v1/orders with Idempotency-Key
  O->>D: Insert order as PENDING
  O->>C: POST /internal/reservations (order ID, items)
  C->>D: Decrement stock and record reservation, one transaction
  alt Reserved
    C-->>O: 200 with product names and prices
    O->>D: Set CONFIRMED and insert outbox event, one transaction
    O-->>B: 201 CONFIRMED
  else Not enough stock
    C-->>O: 409
    O->>D: Set REJECTED
    O-->>B: 409 out of stock
  else Timeout or catalog unavailable
    O-->>B: 202 PENDING
    Note over O,C: The reconciler retries with the same order ID
  end
```

No transaction spans both services. Three rules keep them consistent:

1. **Reservations are idempotent by order ID.** Repeating a request returns the first result and never decrements stock twice.
2. **order-service owns the outcome.** Reservations do not expire by themselves. A reconciler in `order-service` finds orders that have been `PENDING` for more than 2 minutes and retries them. After 15 minutes it cancels the order and releases the stock.
3. **State changes are conditional.** Updates include `WHERE status = 'PENDING'`, so a request handler and the reconciler cannot both decide the outcome. Releasing an unknown order ID records it as released, which blocks a late reservation.

## Order-to-notification flow

```mermaid
sequenceDiagram
  autonumber
  participant D as Aurora
  participant R as outbox relay
  participant T as SNS topic
  participant Q as SQS queue
  participant W as notification-worker
  participant U as user-service
  participant M as SES or SNS SMS
  Note over D: Order and event were committed together
  R->>D: Lock a batch of unpublished events
  R->>T: Publish
  R->>D: Mark published and commit
  T->>Q: Deliver
  W->>Q: Long poll
  Q-->>W: Event (hidden for 60 s)
  W->>U: Get contact details and preferences
  W->>D: Claim event ID and channel
  alt Not already sent
    W->>M: Send message
    W->>D: Mark sent
  end
  W->>Q: Delete message
  Note over Q,W: After 5 failed receives, SQS moves the message to the dead-letter queue
```

- **Delivery is at least once.** The relay can publish an event twice, and SQS can deliver one twice. The worker skips an event and channel already marked as sent.
- **A duplicate message remains possible.** If the worker stops after SES accepts an email but before recording it, the retry sends that email again. We accept this rare case.
- **Order is not guaranteed.** Each event describes one completed change and has its own template, so the worker does not depend on sequence.
- **Events carry no contact details.** They hold the user ID, and the worker fetches the address when it sends.
- **SMS is opt-in** and requires a verified phone number.

## Delivery flow

```mermaid
flowchart LR
  dev["Merge request"] --> checks["GitLab CI:<br/>lint, test, scan, plan"]
  checks --> main["Merge to main"]
  main --> build["Build image,<br/>scan, push to ECR"]
  build --> bump["Commit image digest<br/>to deploy/ for dev"]
  bump --> git[("Git: deploy/")]
  git --> argo["Argo CD in each cluster"]
  argo --> devenv["dev"]
  devenv --> promote["Promotion merge requests"]
  promote --> git
  argo --> staging["staging"]
  argo --> prod["prod"]
  main --> tf["Terraform apply:<br/>by an engineer, never run here"]
  main --> web["Frontend build:<br/>sync to S3"]
```

- CI never needs credentials for a Kubernetes cluster. Argo CD in each cluster pulls its desired state from Git.
- An image is built once and promoted by digest. All environments pull it from the same ECR repository.
- Promotion to staging and prod is a reviewed merge request. Rollback is a Git revert.
- Commits that change only `deploy/` do not start image builds, which prevents a pipeline loop.
- Database migrations run as an Argo CD pre-sync Job. They must work with the previous application version, because old and new pods overlap during a rollout.

## Scaling and scheduling

| Layer | Mechanism | Signal |
|---|---|---|
| API pods | HPA | CPU at 60% of request |
| notification-worker | KEDA | SQS queue length, 100 messages per replica |
| Outbox relay | Fixed at 2 replicas | None; replicas skip rows locked by each other |
| Nodes | Karpenter | Pods that cannot be scheduled |
| Database reads | Aurora reader auto scaling | Reader CPU |

A small managed node group runs Karpenter, CoreDNS, Argo CD and the monitoring stack. Karpenter provides nodes for the application pods. API pods use topology spread across AZs, a PodDisruptionBudget, and readiness gates tied to the ALB target state.

## Observability

- **Metrics:** Prometheus scrapes pods and cluster components, and Grafana displays them. CloudWatch supplies ALB, Aurora, RDS Proxy, ElastiCache, SQS and SES metrics, which Grafana reads as a second data source.
- **Logs:** services write JSON to standard output, and Fluent Bit sends it to CloudWatch Logs. Logs include a request ID and user ID, never tokens, addresses or phone numbers.
- **Correlation:** services pass the W3C `traceparent` header on HTTP calls and in event metadata. A tracing backend is not in scope.
- **Alerts:** [Reliability](reliability.md#alerts) lists them.
