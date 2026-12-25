# Runbooks

**Nobody has run these.** Nothing is deployed, so treat every command as untested. Commands assume bash, the AWS CLI, `kubectl` and `jq`.

| Runbook | Alert |
|---|---|
| [Error budget burning fast](error-budget-burn.md) | `ErrorBudgetBurnFast` (page) |
| [Outbox delayed](outbox-delayed.md) | `OutboxDelayed`, `OutboxMetricMissing` (page) |
| [Pending orders stuck](pending-orders-stuck.md) | `PendingOrdersStuck`, `PendingOrdersMetricMissing` (page) |
| [SES reputation](ses-reputation.md) | `atlas-prod-ses-bounce-rate`, `atlas-prod-ses-complaint-rate` (page) |
| [Dead-letter queue replay](dead-letter-queue-replay.md) | `atlas-<env>-dlq-*` (ticket) |
| [Release rollback](release-rollback.md) | |
| [Database restore](database-restore.md) | |
| [Cluster upgrade](cluster-upgrade.md) | |
| [Region recovery](region-recovery.md) | |

## Get access first

Set the environment in every terminal. Use the matching `atlas-<env>-admin` IAM role.

```bash
export ENV=prod AWS_REGION=ap-south-1
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)
```

**Kubernetes.** The API is private, so tunnel through the runner host (needs the Session Manager plugin). Keep the first terminal open. Forward ports only; never open a shell on that host and type credentials.

```bash
# Terminal 1
RUNNER=$(aws ec2 describe-instances --filters Name=tag:Name,Values=atlas-$ENV-gitlab-runner \
  Name=instance-state-name,Values=running --query 'Reservations[0].Instances[0].InstanceId' --output text)
API=$(aws eks describe-cluster --name atlas-$ENV --query cluster.endpoint --output text | sed 's|https://||')
aws ssm start-session --target "$RUNNER" --document-name AWS-StartPortForwardingSessionToRemoteHost \
  --parameters "host=$API,portNumber=443,localPortNumber=8443"
```

```bash
# Terminal 2
API=$(aws eks describe-cluster --name atlas-$ENV --query cluster.endpoint --output text | sed 's|https://||')
aws eks update-kubeconfig --name atlas-$ENV --alias atlas-$ENV
CLUSTER=$(kubectl config view --minify -o jsonpath='{.contexts[0].context.cluster}')
kubectl config set-cluster "$CLUSTER" --server=https://localhost:8443 --tls-server-name="$API"
kubectl -n atlas get pods
```

**Grafana and Prometheus** (dashboards are in the `atlas /` group):

```bash
kubectl -n monitoring port-forward svc/kube-prometheus-stack-grafana 3000:80   # http://localhost:3000
kubectl -n monitoring port-forward svc/monitoring-prometheus 9090:9090         # http://localhost:9090/alerts
```

**Database** (a temporary pod; it asks for the administrator password):

```bash
# Prints the password. Do not paste it anywhere else.
SECRET=$(aws rds describe-db-clusters --db-cluster-identifier atlas-$ENV \
  --query 'DBClusters[0].MasterUserSecret.SecretArn' --output text)
aws secretsmanager get-secret-value --secret-id "$SECRET" --query SecretString --output text | jq -r .password

DB=$(aws rds describe-db-clusters --db-cluster-identifier atlas-$ENV --query 'DBClusters[0].Endpoint' --output text)
kubectl -n default run psql --rm -it --restart=Never --image=postgres:17.6-alpine -- \
  psql "host=$DB user=atlas_admin dbname=atlas sslmode=require"
```

**Logs** are in the CloudWatch log group `/atlas/<env>/apps`:

```bash
aws logs tail /atlas/$ENV/apps --since 30m --filter-pattern '"request failed"'
```
