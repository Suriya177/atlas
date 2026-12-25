# Capacity estimates

**These are untested design estimates.** No load test has been run. The per-pod throughput, cache hit rate and query counts below are assumptions, and real measurements could change the results several times over.

## Traffic

Approved inputs: 1,000,000 registered users, 100,000 daily active users and 5,000,000 requests per day.

| Measure | Value | Basis |
|---|---:|---|
| Requests per active user per day | 50 | 5,000,000 / 100,000 |
| Average rate | 58 requests/s | 5,000,000 / 86,400 |
| Peak rate | 600 requests/s | About 10 times average |
| Design headroom | 2,000 requests/s | About 3.3 times peak |

These rates cover API requests. CloudFront serves static files separately.

Assumed split of API requests:

| Service | Share | At peak | At headroom |
|---|---:|---:|---:|
| catalog-service | 80% | 480/s | 1,600/s |
| order-service | 12% | 72/s | 240/s |
| user-service | 8% | 48/s | 160/s |

Most order traffic is reading order status. Order creation is much lower: if 5% of active users order each day, that is 5,000 orders per day, or about 0.6 per second at peak. The write path is sized for **20 orders per second** to absorb a sales event.

## Pods

Assumption: one pod with a 500m CPU request and 512 MiB of memory sustains 100 requests/s at the 60% HPA target. The "with one AZ lost" column multiplies by 1.5, because two of the three zones must then carry the load.

| Workload | Needed at headroom | With one AZ lost | Prod min | Prod max |
|---|---:|---:|---:|---:|
| catalog-service | 16 | 24 | 6 | 40 |
| order-service | 3 | 5 | 3 | 15 |
| user-service | 2 | 3 | 3 | 12 |
| notification-worker (250m CPU) | 3 | 5 | 2 | 20 |
| outbox relay (100m CPU) | 1 | 2 | 2 | 2 |

The minimum replicas do not cover the full headroom. Scaling from minimum to 2,000 requests/s takes time for the HPA to react and possibly for nodes to start. For a planned event, raise the minimums beforehand.

## Nodes

| Item | Estimate |
|---|---:|
| Application CPU at headroom, with one AZ lost | 32 API pods x 0.5 + 5 workers x 0.25 + 0.2 = 17.5 vCPU |
| Usable CPU per 4-vCPU node, after reservations and imperfect packing | About 2.9 vCPU |
| Application nodes at headroom | 7 |
| Application nodes at maximum replicas | 14 (38.7 vCPU) |
| System managed node group | 3 nodes of 4 vCPU, one per AZ |

Set the Karpenter limit to 80 vCPU. This allows room for rolling updates while capping runaway cost. Use Arm64 (Graviton) nodes, with images built for both Arm64 and x86-64 so that they also run on developer machines.

## Database

| Input | Assumption | Queries/s at headroom |
|---|---|---:|
| Catalog reads | 90% cache hit, 2 queries per miss | 320 |
| Order reads | 2 queries per request | 480 |
| User requests | 1 query per request | 160 |
| Order creation | 20/s, about 8 statements each | 160 |
| **Total** | | **About 1,100** |

- **Cold cache:** catalog queries rise from 320/s to 3,200/s, and the total to about 4,000/s. catalog-service limits its concurrent database queries and returns `503` beyond that limit, which protects ordering.
- **Instances:** start with one writer and one reader, each with 4 vCPU and 32 GiB (`db.r7g.xlarge` class), in different AZs. Allow reader auto scaling up to three.
- **Connections:** at maximum replicas, 89 pods with up to 10 connections each open 890 client connections. RDS Proxy shares a smaller set of database connections among them.
- **Storage:** about 1 GB for users, under 1 GB for 100,000 products, and roughly 4 GB per year for orders at 2 KB each including items and indexes. Data volume is not a scaling concern at this size.

## Cache

100,000 products at an assumed 5 KB each take 500 MB. With lists and overhead, plan for 1 to 2 GB. Use one primary and one replica in different AZs, on nodes with at least 6 GB of memory, with the `allkeys-lru` eviction policy.

## Events and notifications

| Measure | Estimate |
|---|---:|
| Emails per day | 10,000 (2 per order: confirmed and shipped) |
| SMS per day | 1,000 (assuming 10% of users opt in) |
| Burst rate | About 44 messages/s (20 confirmations and 20 shipping updates per second, plus SMS) |
| Assumed worker throughput | 20 messages/s per pod |
| Workers for that burst | 3 |

The SES account sending rate may be the real limit. The queue holds the excess, so a low rate delays messages without losing them. At 14 emails/s, for example, a backlog of 10,000 takes about 12 minutes.

## Cognito quotas

Assume three authentication operations (sign-ins and token refreshes) per active user per day: 300,000 per day, or 3.5/s on average, 35/s at peak and about 116/s at headroom. The default `UserAuthentication` quota is 120 requests/s for each account and region, and dev and staging use the same quota. That leaves almost no margin at headroom, so a real deployment should request an increase. Access tokens last 60 minutes to limit refresh traffic.

## What to measure first

If this were ever deployed, these measurements would replace the assumptions that matter most:

1. Requests per second per pod at 60% CPU, for each service.
2. Catalog cache hit rate, and database load with an empty cache.
3. RDS Proxy session pinning, which determines whether connection pooling works.
4. Time from a traffic increase until new pods are ready, including starting a node.
