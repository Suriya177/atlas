# Error budget burning fast

**Means:** more than 1.44% of API requests have returned 5xx for an hour, and still do. Customers see errors. [Access setup](README.md#get-access-first).

## 1. Find what is failing

In Grafana, open **atlas / API overview**: which service and status? Then:

```bash
kubectl -n atlas get pods            # restarts, Pending, not Ready
kubectl -n atlas get events --sort-by=.lastTimestamp | tail -20
aws logs tail /atlas/$ENV/apps --since 30m --filter-pattern '"request failed"'
git log -5 --oneline -- deploy/environments/$ENV
```

## 2. Act on what you see

| Finding | Do |
|---|---|
| Errors began with a release | [Roll back](release-rollback.md). Do this before investigating further |
| `503 overloaded` or database timeouts | Check **atlas / Data stores**. High writer CPU: find slow queries with the SQL below. A failover in progress ends by itself within minutes |
| One service crash-looping | `kubectl -n atlas logs deploy/<service> --previous` |
| Pods `Pending` | `kubectl -n atlas describe pod <pod>`, then `kubectl get nodeclaims` |
| At maximum replicas | Raise `max` in `deploy/environments/$ENV/services/<service>.yaml` through a merge request |
| One Availability Zone unhealthy | Check the AWS Health Dashboard. Pods reschedule by themselves |

```sql
SELECT pid, now() - query_start AS running, left(query, 120) FROM pg_stat_activity
 WHERE state = 'active' ORDER BY running DESC NULLS LAST LIMIT 10;
-- Stop one query: SELECT pg_cancel_backend(<pid>);
```

## 3. Confirm

The 5-minute ratio on the dashboard falls below 1.44% and the alert resolves. Errors that the load balancer returns without reaching a pod are not in this metric; check `HTTPCode_ELB_5XX_Count` for the ALB in CloudWatch.
