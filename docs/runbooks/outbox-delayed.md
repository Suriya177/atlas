# Outbox delayed

**Means:** committed order events are not reaching SNS, so notifications are late. Orders still work and no event is lost. `OutboxMetricMissing` means the relay is down or cannot query the table. [Access setup](README.md#get-access-first).

## 1. Check the relay

```bash
kubectl -n atlas get pods -l app.kubernetes.io/name=outbox-relay
kubectl -n atlas logs -l app.kubernetes.io/name=outbox-relay --tail=50
```

## 2. Act

| Log or state | Do |
|---|---|
| Pods not running | `kubectl -n atlas describe pod <pod>` for the reason; after a bad release, [roll back](release-rollback.md) |
| `publishing failed` with access denied | Check the relay's Pod Identity role and `orderEventsTopicArn` in `deploy/environments/$ENV/env.yaml` |
| `publishing failed` with timeouts | Check SNS in the AWS Health Dashboard. Publishing resumes by itself |
| Database errors | Check **atlas / Data stores** and the proxy. Then restart: `kubectl -n atlas rollout restart deploy/outbox-relay` |

One event that SNS always rejects blocks every later one. Find the oldest:

```sql
SELECT event_id, event_type, created_at, length(payload::text) AS bytes
  FROM orders.outbox WHERE published_at IS NULL ORDER BY created_at LIMIT 10;
```

Only if the logs show that this one event is rejected, set it aside. Record the ID: **its notification is never sent.**

```sql
UPDATE orders.outbox SET published_at = now() WHERE event_id = '<event_id>';
```

## 3. Confirm

`SELECT count(*) FROM orders.outbox WHERE published_at IS NULL;` returns about 0.
