# Pending orders stuck

**Means:** an order has been `PENDING` for over 20 minutes. The reconciler in `order-service` should have confirmed or cancelled it after 15, so it is failing. `PendingOrdersMetricMissing` means `order-service` is down or cannot query the table. [Access setup](README.md#get-access-first).

## 1. Look

```bash
kubectl -n atlas get pods -l 'app.kubernetes.io/name in (order-service,catalog-service)'
kubectl -n atlas logs -l app.kubernetes.io/name=order-service --tail=200 --prefix | grep -Ei 'reconciler|release|cancelled'
```

```sql
SELECT id, created_at, next_attempt_at, release_needed FROM orders."order"
 WHERE status = 'PENDING' ORDER BY created_at LIMIT 20;
```

## 2. Act

| Finding | Do |
|---|---|
| `catalog-service` down or erroring | Fix it first; the reconciler then finishes the orders by itself |
| `reconciler failed` with database errors | Check **atlas / Data stores**, then `kubectl -n atlas rollout restart deploy/order-service` |
| Calls to the catalog rejected (401 or 403) | Check `oidcIssuer` in `env.yaml`: the catalog verifies the caller's token against it |
| Calls time out | Check the NetworkPolicy of both services: `kubectl -n atlas get networkpolicy` |
| Began with a release | [Roll back](release-rollback.md) |

Do not change order status by hand. It skips the stock release and the event.

## 3. Confirm

The query returns no order older than 20 minutes. Cancelled orders produce a cancellation message to the customer.
