# SES reputation

**Means:** the account's bounce rate is above 4% or complaint rate above 0.08%. AWS can review or pause all sending, for every environment, since they share the account. [Access setup](README.md#get-access-first).

## 1. Look

```bash
aws sesv2 get-account --query '[EnforcementStatus,SendingEnabled,SendQuota]'
aws sesv2 list-suppressed-destinations --page-size 20   # contains addresses: do not copy them into tickets
kubectl -n atlas logs -l app.kubernetes.io/name=notification-worker --tail=100
```

Ask: did a test or load run send to made-up addresses (check dev and staging)? Is someone creating accounts to send mail to others? Did a release change who gets mail?

## 2. Stop the cause

Pause the worker that is sending. Messages wait in the queue for up to 4 days.

```bash
kubectl -n atlas annotate scaledobject notification-worker autoscaling.keda.sh/paused-replicas=0 --overwrite
# Resume after the cause is fixed:
kubectl -n atlas annotate scaledobject notification-worker autoscaling.keda.sh/paused-replicas-
```

For sign-up abuse, block the source in WAF and disable the accounts in Cognito.

## 3. Follow up

Check the SES console's reputation page and answer any AWS Support case with the cause and the fix. The rates fall slowly, as more good mail is sent.
