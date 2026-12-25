# Versions and sources

Checked on 25 December 2026 against the linked pages. Recheck before each phase, because these change often.

## Chosen versions

| Component | Choice | What the source says |
|---|---|---|
| Kubernetes on EKS | 1.36 | EKS standard support covers 1.35, 1.36 and 1.37. Support for 1.36 ends 2 August 2027. [EKS versions](https://docs.aws.amazon.com/eks/latest/userguide/kubernetes-versions.html) |
| KEDA | 2.21 | Tested with Kubernetes 1.34 to 1.36. [KEDA compatibility](https://keda.sh/docs/latest/operate/cluster/) |
| Karpenter | 1.16 | Kubernetes 1.36 needs 1.13 or later; 1.37 needs 1.15. [Karpenter compatibility](https://karpenter.sh/docs/upgrading/compatibility/) |
| Argo CD | 3.6 | Tested with Kubernetes 1.34 to 1.37. [Argo CD installation](https://argo-cd.readthedocs.io/en/stable/operator-manual/installation/) |
| AWS Load Balancer Controller | 3.x | Latest release is 3.8.0; the EKS guide documents 3.6.3. [Releases](https://github.com/kubernetes-sigs/aws-load-balancer-controller/releases), [EKS guide](https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html) |
| Terraform | 1.17.x | Latest release is 1.17.3. [Releases](https://github.com/hashicorp/terraform/releases) |
| Terraform AWS provider | 6.x | Latest release is 6.75.0. [Releases](https://github.com/hashicorp/terraform-provider-aws/releases) |
| Aurora PostgreSQL | 17 (17.12 is the newest minor) | Standard support for 17 ends 28 February 2030; 17.7 is the LTS release. Aurora also offers 18. [Release calendar](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraPostgreSQLReleaseNotes/aurorapostgresql-release-calendar.html) |
| Valkey on ElastiCache | 9.1 | 9.2 is the newest listed. This design needs no feature specific to either. [Engine versions](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/engine-versions.html) |
| Node.js | 26 | LTS since 28 October 2026, supported to 30 April 2029. Node.js 20 reached end of life on 30 April 2026. [Release schedule](https://github.com/nodejs/Release) |

## Versions pinned in the pipelines

The tags existed in their registries on 25 December 2026. They are pinned by tag, not digest, and no job has run with them.

| Tool | Version |
|---|---|
| Node.js image | `node:26.5-alpine` (the service Dockerfile uses `node:26-alpine`) |
| Terraform | `hashicorp/terraform:1.17.3` |
| tflint | 0.66.0 |
| Trivy | 0.77.0 |
| Helm | `alpine/helm:3.19.0` |
| BuildKit | `moby/buildkit:v0.30.0-rootless` |
| Amazon ECR credential helper | 0.13.0, checked by SHA-256 |
| AWS CLI | `amazon/aws-cli:2.34.0` |
| Git | `alpine/git:v2.52.0` |
| Prometheus (`promtool`, local check) | 3.9.0 |
| kube-prometheus-stack chart | 96.9.5 |

## Facts that shaped the design

| Fact | Effect | Source |
|---|---|---|
| Terraform's DynamoDB state locking is deprecated; `use_lockfile` replaces it and is off by default | Turn on S3 locking | [S3 backend](https://developer.hashicorp.com/terraform/language/backend/s3) |
| The RDS Proxy default endpoint covers only two AZs; additional endpoints cover all the AZs specified | Create a read/write endpoint across three AZs | [RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/rds-proxy.html) |
| RDS Proxy supports Aurora PostgreSQL 17.4 and later, but does not support pinning filters for PostgreSQL | Avoid session state in service code | [Support](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.Aurora_Fea_Regions_DB-eng.Feature.RDS_Proxy.html), [pinning](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/rds-proxy-pinning.html) |
| RDS Proxy is unavailable in some zones; the documentation lists none in `ap-south-1` | Use all three zones | [RDS Proxy](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/rds-proxy.html) |
| Aurora keeps automated backups for 1 to 35 days, typically restorable to within 5 minutes of now | Recovery point targets | [Aurora backups](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Managing.Backups.html) |
| Cognito's default `UserAuthentication` quota is 120 requests/s and includes token refresh | Request an increase before reaching headroom | [Cognito quotas](https://docs.aws.amazon.com/cognito/latest/developerguide/quotas.html) |
| SQS standard queues can deliver a message more than once | Deduplicate in the worker | [Visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html) |
| SNS discards a message after its retries unless the subscription has a dead-letter queue | Add one to the subscription | [SNS retries](https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html) |
| New SES accounts are limited to 200 emails a day and 1 per second | Production access is a launch requirement | [SES quotas](https://docs.aws.amazon.com/ses/latest/dg/quotas.html) |
| SNS text messages are sent through AWS End User Messaging SMS | Manage sender registration there | [SNS SMS](https://docs.aws.amazon.com/sns/latest/dg/sns-mobile-phone-number-as-subscriber.html) |
| CloudFront needs its ACM certificate in `us-east-1` | Separate provider alias | [Certificate requirements](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cnames-and-https-requirements.html) |
| AWS recommends OAC over origin access identity; OAC does not work with S3 website endpoints | Use a normal bucket origin with OAC | [S3 origin access](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) |
| An IAM OIDC provider needs a publicly reachable discovery document | Use runners inside the VPC for self-managed GitLab | [IAM OIDC providers](https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_create_oidc.html) |
| The default quota is 5 Elastic IPs per region, and this design uses 5 | Request an increase before deploying | [VPC quotas](https://docs.aws.amazon.com/vpc/latest/userguide/amazon-vpc-limits.html) |
| EKS Pod Identity needs Linux EC2 nodes and an agent; it does not support Fargate | Fits the chosen nodes | [Pod Identity](https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html) |

## Not verified

Check these in the phase shown.

| Item | Phase |
|---|---|
| Kubernetes versions supported by AWS Load Balancer Controller 3.x; the pages checked did not state a range | 4 |
| Versions and Pod Identity support for ExternalDNS, External Secrets Operator, Fluent Bit and the Prometheus stack | 4 |
| Availability and memory of the suggested instance classes in the chosen region | 2 |
| Whether the chosen PostgreSQL client library avoids RDS Proxy pinning in normal use | 3 |
| Cognito refresh token rotation settings, custom domain certificate rules and replication options | 2 |
| SMS registration rules for the destination countries | 2 |
| SES bounce and complaint thresholds used in the alerts; not rechecked in Phase 5 | Before deployment |
| Rootless BuildKit on an Amazon Linux 2023 runner with `seccomp=unconfined` | Before the first pipeline |
| Alertmanager's SNS publishing with EKS Pod Identity | Before deployment |
| Aurora failover time; the 2-minute target is an assumption | 2 |
| Licensing and features of local AWS emulators | 3 |
| All AWS prices | Before any deployment |
