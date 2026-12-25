# Infrastructure

Terraform for every AWS resource in the design, in `ap-south-1`. All three environments share one AWS account.

**This code has never been applied to AWS.** The checks below run offline, so they cannot catch problems that only AWS would report, such as quotas or missing instance types. The account ID, domains and GitLab address are placeholders. `allowed_account_ids` makes Terraform stop if real credentials belong to a different account.

## Layout

| Path | Contents |
|---|---|
| `bootstrap/` | State bucket and its key; keeps its own state locally |
| `environments/{dev,staging,prod}/` | One root per environment, holding only the settings that differ |
| `environments/shared/` | DNS zone, image repositories, CloudTrail and GuardDuty for the whole account |
| `modules/platform/` | Combines the modules below into one environment |
| `modules/network/` | VPC, subnets, NAT, endpoints, flow logs |
| `modules/eks/` | Cluster, system nodes, add-ons, administrator access |
| `modules/cluster-controllers/` | AWS permissions for Karpenter, the load balancer controller, External Secrets, Fluent Bit and Grafana |
| `modules/pod-role/` | One IAM role for one Kubernetes service account |
| `modules/gitlab-runner/` | Runner host inside the VPC |
| `modules/data/` | Aurora, RDS Proxy and Valkey |
| `modules/messaging/` | Order events topic, notifications queue and dead-letter queues |
| `modules/email/` | SES domain and its DNS records |
| `modules/auth/` | Cognito user pool, app client and sign-in domain |
| `modules/edge/` | Certificates, WAF, frontend bucket and CloudFront |
| `modules/service-roles/` | One IAM role per service, ExternalDNS and KEDA |
| `modules/alarms/` | CloudWatch alarms that work when the cluster is down, and the alert topic |
| `modules/backup/` | Daily database copy in a second region (prod) |
| `testing/mocks/` | Fake AWS values for `terraform test` |

| Setting | dev | staging | prod |
|---|---|---|---|
| VPC | 10.0.0.0/16 | 10.10.0.0/16 | 10.20.0.0/16 |
| NAT gateways | 1 | 1 | 3 |
| System nodes | 2 to 3 `t4g.large` | 2 to 4 `t4g.large` | 3 to 6 `m7g.xlarge` |
| Aurora | 1 `db.t4g.medium` | 2 `db.t4g.large` | 2 `db.r7g.xlarge`, up to 3 readers |
| Valkey | 1 `cache.t4g.micro` | 2 `cache.t4g.small` | 2 `cache.r7g.large` |
| Interface endpoints | None | None | 7 services |
| Deletion protection | No | No | Yes |
| Log retention | 7 days | 14 days | 30 days |

## Check the code

```bash
./validate.sh
```

It needs Terraform 1.17 and Docker, but no AWS account. CI sets `ATLAS_SKIP_DOCKER=1` and runs `tflint` and Trivy as separate jobs. It checks formatting, validates every root, runs the mocked tests, lints with `tflint` and scans with Trivy. Accepted scanner findings are explained in `.trivyignore.yaml`.

## If someone deployed this

Replace the placeholder account ID everywhere first, including the backend blocks. Then, in order:

1. Create the IAM roles `atlas-dev-admin`, `atlas-staging-admin`, `atlas-prod-admin` and `atlas-prod-viewer`, or point the roots at existing ones. EKS rejects access entries for roles that do not exist.
2. Request a higher Elastic IP quota. The three environments use five NAT addresses, which is the whole default quota for a region.
3. Apply `bootstrap/`, and store its local state file safely. If the account has used Spot before, import `AWSServiceRoleForEC2Spot` first.
4. Apply `environments/shared`, then set its name servers at the domain registrar. Certificates cannot be issued until that works.
5. In an environment root, create only the runner token secret, set its value from GitLab, and then apply the rest. Without a value, the runner's boot script gives up after about 10 minutes. In GitLab, mark the prod runner as protected so that it runs only protected branches.
6. Reach the private Kubernetes API through the runner host with a Session Manager port-forwarding session, then install Argo CD with that environment's admin role. Use port forwarding only: CI jobs share this host, so never type credentials in a shell on it.

If GitLab is reachable only on a private network, the VPCs also need a VPN or Transit Gateway route to it. This code does not create one.

## Notes for later phases

- **CI plans** must use `terraform plan -lock=false`, because the runner cannot write lock files. Each phase must add read permissions for its new resource types to `modules/gitlab-runner/iam.tf`.
- **Database users** (`atlas_users`, `atlas_catalog`, `atlas_orders`, `atlas_notifications`, `atlas_migrator`) must be created once by the `atlas_admin` user and granted `rds_iam`. The services then sign in with IAM and have no passwords.
- **WAF managed rules** start in count mode. The rate limits block from the start.
- **Phase 4** must use the service account names in `modules/cluster-controllers/main.tf` and `modules/service-roles/main.tf`. It must also pass the region and VPC ID to the load balancer controller, because pods cannot read them from instance metadata.
- **`modules/cluster-controllers/boundaries.tf`** adds limits to the published controller policies. Nobody has tested them with the controllers running.
- **Karpenter's policies** come from release 1.16.0 and the load balancer controller's from 3.8.0. Update them together with the controllers.
