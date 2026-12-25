# Kubernetes delivery

Helm charts and Argo CD applications for dev, staging and prod. **None of this has run on a cluster.** The repository URL, account ID, domains, image digests and `REPLACE` values are placeholders.

## Layout

| Path | Contents |
|---|---|
| `charts/service/` | One chart for every workload: Deployment, Service, ServiceAccount, HPA or KEDA, disruption budget, NetworkPolicy, PodMonitor |
| `charts/app-base/` | API Ingress and the migration Job (Argo CD pre-sync hook) |
| `charts/cluster-config/` | Namespaces, default deny, storage class, secret store, Karpenter node class and pools |
| `charts/argocd-apps/` | App-of-apps: projects, platform components with pinned chart versions, and the applications |
| `services/` | Values for each workload, the same in all environments |
| `environments/<env>/` | `env.yaml` (Terraform outputs), `images.yaml` (digests), `services/` (scaling) |
| `platform/` | Fixed values for the platform charts |
| `monitoring/` | Alert rules and Grafana dashboards, applied as the `monitoring-config` application |
| `argocd/` | Argo CD's own values and one root application per environment |
| `bootstrap/` | One-time database user setup |

All workloads form one Argo CD application, `atlas`, so that migrations finish before any of them changes.

## Placeholders

Fill `environments/<env>/env.yaml` from `terraform output` in `infra/environments/<env>`. Also replace the account ID in `registry` and the ARNs, the domains, and the repository URL in `charts/argocd-apps/values.yaml` and `argocd/root-*.yaml`.

| Key in `env.yaml` | Terraform output |
|---|---|
| `vpcId` | `network.vpc_id` |
| `oidcIssuer` | `cluster.oidc_issuer` |
| `interruptionQueue` | `controllers.interruption_queue_name` |
| `dbWriteHost`, `dbReadHost`, `dbDirectHost` | `application.data.database_write_host`, `database_read_host`, `database_direct_host` |
| `valkeyHost`, `valkeyUser`, `valkeyReplicationGroupId` | `application.data.valkey_host`, `valkey_user`, `valkey_replication_group_id` |
| `orderEventsTopicArn`, `queueUrl` | `application.messages.topic_arn`, `queue_url` |
| `userPoolId`, `jwtIssuer`, `jwtClientId` | `application.auth.user_pool_id`, `issuer`, `client_id` |
| `alertTopicArn` | `application.alerts` |
| `sesConfigurationSet` | `application.email.configuration_set_name` |
| `certificateArn`, `webAclArn` | `application.edge.api_certificate_arn`, `api_web_acl_arn` |

`images.yaml` holds digests from ECR. CI writes them for dev; promotion copies them to staging and prod in a reviewed merge request.

## Install order

Run these against the private API, through the port forwarding described in `infra/README.md`.

1. Apply Terraform, push the five images, fill the placeholders and commit them.
2. Create the Grafana secret in Secrets Manager: name `atlas/<env>/apps/grafana`, keys `admin-user` and `admin-password`, encrypted with `alias/atlas-<env>`. Without it, the sync stops at `cluster-config`.
3. Install Argo CD, then give it read access to the Git repository (a deploy token, added as a repository secret).

   ```bash
   helm install argocd argo-cd --repo https://argoproj.github.io/argo-helm --version 10.20.14 \
     -n argocd --create-namespace -f deploy/argocd/values.yaml
   kubectl apply -f deploy/argocd/root-<env>.yaml
   ```

4. Argo CD then syncs in waves: projects; Karpenter, load balancer controller, External Secrets, KEDA, metrics-server; `cluster-config`; monitoring, ExternalDNS, Fluent Bit; `atlas`.
5. The first `atlas` sync fails at the migration Job until the database users exist. Run the bootstrap below, then sync `atlas` again.

## Database user bootstrap

An administrator runs `node dist/main.js bootstrap` once per environment, with the password that Aurora manages in Secrets Manager. Run this from your own machine, not on the runner host.

Edit `bootstrap/db-bootstrap.yaml` (image digest, writer endpoint and data subnets; the file has dev's), then:

```bash
ARN=$(aws rds describe-db-clusters --db-cluster-identifier atlas-<env> \
  --query 'DBClusters[0].MasterUserSecret.SecretArn' --output text)
aws secretsmanager get-secret-value --secret-id "$ARN" --query SecretString --output text |
  python3 -c 'import json,sys; s=json.load(sys.stdin); print(json.dumps({"apiVersion":"v1","kind":"Secret","metadata":{"name":"db-admin","namespace":"atlas"},"stringData":{"username":s["username"],"password":s["password"]}}))' |
  kubectl create -f -
kubectl apply -f deploy/bootstrap/db-bootstrap.yaml
kubectl -n atlas wait --for=condition=complete job/db-bootstrap --timeout=5m
kubectl -n atlas delete secret db-admin
kubectl delete -f deploy/bootstrap/db-bootstrap.yaml
```

The password passes through a Kubernetes Secret for the length of the Job, and appears in the API audit trail only as metadata.

## Notes

- Promotion changes only `images.yaml`. Rollback is a Git revert; migrations must work with the previous version.
- The ALB checks health on port 8081 (`/readyz`), because port 8080 has no health route. Its listener rules send traffic only to 8080.
- NetworkPolicies allow HTTPS to any address, because AWS, Cognito and EKS public key addresses change.
- Only Argo CD should change the Ingress in staging and prod. No policy here enforces that.
- ExternalDNS does not delete records; remove them by hand if a host goes away.
