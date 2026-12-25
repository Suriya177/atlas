# Reliability and disaster recovery

These objectives are design targets. No failover, restore or load test has been run, and none will be run against AWS in this project.

## Service objectives

| Measure | Target over 30 days |
|---|---|
| API availability (responses other than 5xx) | 99.9%, or about 43 minutes of downtime |
| Catalog reads | 95% within 200 ms at the ALB |
| Order creation | 95% within 800 ms at the ALB |
| Order email handed to SES | 99% within 5 minutes of confirmation |

## Failure behaviour

| Failure | Expected effect | Recovery |
|---|---|---|
| One pod | In-flight requests may fail | Kubernetes replaces it; clients retry safely with the same idempotency key |
| One node | Several pods lost | Pods reschedule; Karpenter adds a node |
| One AZ | A third of pods, possibly the database writer | The ALB uses the remaining zones; Aurora promotes a reader; HPA and Karpenter restore capacity |
| Aurora writer | Writes fail briefly | Automatic failover; target under 2 minutes |
| Valkey | Slower catalog, higher database load | Failover to the replica; reads fall back to the database under a concurrency limit |
| catalog-service | Browsing fails; orders return `202` | The reconciler completes pending orders |
| user-service | Profiles fail; notifications retry | Queue visibility timeout, then the dead-letter queue |
| SNS or SQS | Notifications are delayed | Events stay in the outbox until published |
| SES or SMS | Notifications are delayed | Retry with backoff; replay from the dead-letter queue |
| Cognito | No sign-in or refresh | Existing access tokens work until they expire |
| Bad release | Errors on new pods | Failing readiness checks stop the rollout; revert in Git |
| Region | Full outage | Manual recovery, below |

### Rules for service code

- Set a timeout on every remote call: 50 ms for Valkey, 1 second for internal HTTP, 2 seconds for queries.
- Retry only idempotent operations, at most twice, with jitter. Do not retry in more than one layer.
- Limit concurrency to each dependency, and return `503` when the limit is reached.
- On `SIGTERM`, keep serving for 15 seconds while the ALB stops sending traffic, then finish open requests. The worker stops polling and finishes its current messages. The termination grace period is 60 seconds.
- When SES throttles, increase the message's visibility timeout instead of retrying at once. This avoids using up its five receives during a long provider outage.

### Kubernetes settings in prod

- Spread each API service across zones, and keep the minimum at three or more pods.
- Use PodDisruptionBudgets that allow one unavailable pod (`maxUnavailable: 1`).
- Roll out with `maxUnavailable: 0` and `maxSurge: 25%`.
- Run API pods on On-Demand nodes. The worker may use Spot.

## Alerts

| Alert | Condition | Severity |
|---|---|---|
| Error budget burning fast | 5xx rate above 1.44% for 1 hour and for the last 5 minutes | Page |
| Order creation slow | p95 above 800 ms for 15 minutes | Ticket |
| Outbox delayed | Oldest unpublished event over 5 minutes old | Page |
| Queue delayed | Oldest message over 10 minutes old | Ticket |
| Dead-letter queue not empty | Any message for 5 minutes | Ticket |
| Pending orders stuck | Any order `PENDING` over 20 minutes | Page |
| Database under pressure | Writer CPU above 80% for 15 minutes | Ticket |
| Connections pinned | Pinned sessions above 20% of proxy connections | Ticket |
| Scaling limit reached | Any workload at maximum replicas for 15 minutes | Ticket |
| SES reputation | Bounce rate above 4% or complaint rate above 0.08% | Page |

1.44% is 14.4 times the 0.1% error budget. At that rate, one hour uses about 2% of the 30-day budget. Phase 5 writes a runbook for each paging alert.

## Backup

| Item | Method | Kept for |
|---|---|---|
| Aurora | Continuous backup with point-in-time restore | 35 days in prod, 7 in staging, 1 in dev |
| Aurora, second region | Daily encrypted snapshot copy (prod only) | 35 days |
| Terraform state | S3 versioning; no copy in a second region | 90 days for old versions |
| Images | ECR replication to the second region (prod only) | Images still in use, plus the last 30 |
| Valkey | None | Rebuilt from the database |
| SQS | None | In-flight messages are lost with the region |
| Cognito | None built in | See below |

## Disaster recovery

| Scenario | Recovery point (data lost) | Recovery time |
|---|---|---|
| Loss of an AZ | None for committed orders | Under 5 minutes |
| Accidental data change | About 5 minutes | 2 hours |
| Loss of a cluster | None (data is outside the cluster) | 2 hours |
| Loss of the region | Up to 24 hours | 8 to 12 hours, excluding Cognito |

**Region recovery, in order:** confirm the outage and decide to fail over; apply Terraform in the second region; restore the Aurora snapshot; install Argo CD and sync; check the services; then change DNS.

Known gaps in region recovery:

- **Cognito:** this design keeps no copy of the user pool. User records could be recreated from `users.profile`, but passwords could not, so every user would need a reset. Check whether Cognito's current replication options would close this gap.
- **SES and SMS:** the second region needs its own verified identities, production access and quotas, all arranged in advance.
- **Service quotas** in the second region must be raised in advance.
- **Notifications:** a restored snapshot can contain outbox rows that were already published, so some users may receive a repeat.

If losing 24 hours of orders is unacceptable, an Aurora global database is the next step. It would need a new decision record.
