# Decision records

All records are **accepted for Phase 0**. To change one, add a new record that supersedes it and update the affected documents. Records 1 to 11 cover the approved technology choices, 12 to 17 were made while writing the design, 18 and 19 record the project owner's choices before Phase 1, and 20 was made in Phase 5.

| # | Decision |
|---|---|
| [1](#1-run-services-on-eks) | Run services on EKS |
| [2](#2-one-region-three-availability-zones) | One region, three Availability Zones |
| [3](#3-terraform-with-a-separate-root-for-each-environment) | Terraform with a separate root for each environment |
| [4](#4-gitlab-ci-builds-argo-cd-deploys) | GitLab CI builds, Argo CD deploys |
| [5](#5-hpa-keda-and-karpenter-for-scaling) | HPA, KEDA and Karpenter for scaling |
| [6](#6-aurora-postgresql-behind-rds-proxy) | Aurora PostgreSQL behind RDS Proxy |
| [7](#7-elasticache-for-valkey-as-a-disposable-cache) | ElastiCache for Valkey as a disposable cache |
| [8](#8-sns-and-sqs-for-events) | SNS and SQS for events |
| [9](#9-cognito-for-identity) | Cognito for identity |
| [10](#10-static-frontend-on-s3-and-cloudfront) | Static frontend on S3 and CloudFront |
| [11](#11-cloudwatch-with-in-cluster-prometheus-and-grafana) | CloudWatch with in-cluster Prometheus and Grafana |
| [12](#12-expose-the-api-directly-through-the-alb) | Expose the API directly through the ALB |
| [13](#13-one-database-cluster-one-schema-per-service) | One database cluster, one schema per service |
| [14](#14-transactional-outbox-for-order-events) | Transactional outbox for order events |
| [15](#15-synchronous-stock-reservation-with-reconciliation) | Synchronous stock reservation with reconciliation |
| [16](#16-eks-pod-identity-for-aws-access) | EKS Pod Identity for AWS access |
| [17](#17-kubernetes-136-not-137) | Kubernetes 1.36, not 1.37 |
| [18](#18-one-aws-account-for-all-environments) | One AWS account for all environments |
| [19](#19-self-managed-gitlab-with-a-runner-in-each-vpc) | Self-managed GitLab with a runner in each VPC |
| [20](#20-build-images-with-rootless-buildkit) | Build images with rootless BuildKit |

## 1. Run services on EKS

Run all services on one EKS cluster per environment, with EC2 nodes in private subnets.

- **Pros:** covers the Kubernetes skills this project is meant to demonstrate; standard tools for scaling and delivery; workloads are portable.
- **Cons:** regular cluster and add-on upgrades; more parts to secure; more than four small services strictly need.
- **Rejected:** *ECS on Fargate* is simpler and would suit this workload, but does not meet the Kubernetes goal. *Lambda* suits the traffic shape but would replace most of the platform. *EKS Auto Mode* reduces operations but hides the Karpenter and load balancer setup that the project should show.

## 2. One region, three Availability Zones

Deploy to one region and spread every tier across AZs.

- **Pros:** survives the loss of one AZ; avoids cross-region data conflicts; much cheaper than two regions.
- **Cons:** a regional outage takes the system down, and recovery takes hours.
- **Rejected:** *active-active regions* need conflict handling and roughly double the infrastructure. *A warm standby region* costs more than the assumed recovery objectives justify. *Two AZs* leave less capacity after a failure.

The region is `ap-south-1` (Mumbai). CloudFront certificates must be in `us-east-1` whichever region hosts the application.

## 3. Terraform with a separate root for each environment

Use shared modules and one root directory per environment. Keep state in S3 with S3 native locking (`use_lockfile`), and use a small `infra/bootstrap` root to create the state bucket.

- **Pros:** separate state limits the effect of a mistake; differences between environments are visible in Git; no lock table to maintain.
- **Cons:** some repetition between roots; the bootstrap root has its own local state to look after.
- **Rejected:** *Terraform workspaces* make it easy to act on the wrong environment. *DynamoDB locking* is deprecated by Terraform. *CloudFormation or CDK* tie the code to AWS tooling. *Terragrunt* adds a tool for a small amount of repetition.

## 4. GitLab CI builds, Argo CD deploys

GitLab CI tests, builds and publishes. Argo CD in each cluster applies the Helm charts from `deploy/`.

- **Pros:** CI holds no cluster credentials; Git records what should be running; drift is detected; rollback is a revert.
- **Cons:** Argo CD must be operated and upgraded; a release involves two systems.
- **Rejected:** *`helm upgrade` from CI* is simpler but needs cluster access from CI and does not detect drift. *Flux* is comparable, but Argo CD's interface shows the workflow better. *A separate deployment repository* gives cleaner permissions, but one repository is easier to study.

## 5. HPA, KEDA and Karpenter for scaling

Scale API pods on CPU with HPA, the worker on queue length with KEDA, and nodes with Karpenter.

- **Pros:** each workload scales on a relevant signal; Karpenter picks instance types to fit pending pods.
- **Cons:** three controllers to upgrade together; new nodes take time to start, so sudden spikes rely on spare capacity.
- **Rejected:** *Cluster Autoscaler* needs a node group per instance shape. *HPA on queue length* needs a metrics adapter, which KEDA already provides. *Scaling the worker to zero in prod* saves little and delays the first message; dev may do it.

KEDA creates its own HPA, so never attach a second HPA to the worker.

## 6. Aurora PostgreSQL behind RDS Proxy

Use Aurora PostgreSQL 17 with a writer and at least one reader in prod. Services connect through RDS Proxy.

- **Pros:** relational integrity for orders and stock; storage replicated across AZs; automatic failover; the proxy absorbs connection growth as pods scale.
- **Cons:** costs more than plain RDS; the proxy adds cost, a little latency and restrictions on session state.
- **Rejected:** *RDS PostgreSQL Multi-AZ* would handle this load and cost less, but offers slower read scaling. *DynamoDB* scales further but makes multi-item stock transactions and ad hoc queries harder. *PgBouncer on EKS* avoids the proxy charge but adds a component to operate.

PostgreSQL 17 is chosen over 18 because it has had longer on Aurora and has an LTS release. Pin the current minor version at implementation.

**Constraints on the code.** RDS Proxy pins a session to one connection, which defeats pooling, when it sees certain statements. Services must not use session-level `SET`, SQL `PREPARE`, temporary tables, `LISTEN`, or session advisory locks. Use `SET LOCAL` inside a transaction, and schema-qualified table names in place of `search_path`. Migrations connect directly to the writer.

## 7. ElastiCache for Valkey as a disposable cache

Use a node-based Valkey cluster with one primary and one replica, for catalog reads only.

- **Pros:** removes most catalog load from the database; a full loss costs performance but no data.
- **Cons:** cached data can be out of date; an empty cache raises database load about fourfold.
- **Rejected:** *Redis OSS on ElastiCache* offers nothing extra needed here. *ElastiCache Serverless* removes sizing work but makes cost less predictable. *In-process caching alone* multiplies misses by the number of pods. *No cache* is viable at average load, but not at the headroom target with the chosen instances.

Do not store sessions, idempotency keys, stock counts or anything else that must survive in Valkey.

## 8. SNS and SQS for events

Publish order events to an SNS topic, delivered to an SQS queue with a dead-letter queue. Use standard types, not FIFO. The worker sends email with SES and SMS with SNS.

- **Pros:** no brokers to operate; the queue absorbs bursts and provider outages; new consumers can subscribe without changing order-service.
- **Cons:** duplicate and out-of-order delivery must be handled; with one consumer today, SNS is an extra step kept for later use.
- **Rejected:** *SQS alone* is simpler, but adding a consumer would mean changing the publisher. *Amazon MSK (Kafka)* offers replay and high throughput that about 40 events/s does not need. *EventBridge* has richer routing than one event type family needs. *FIFO* adds limits, and notifications do not need strict order.

SNS text messages are delivered through AWS End User Messaging SMS, which also manages sender IDs and registration.

## 9. Cognito for identity

Cognito stores credentials and issues tokens. Services validate access tokens themselves.

- **Pros:** no password storage in this project; MFA and account recovery included; no per-request call to an identity service.
- **Cons:** request quotas need attention at headroom; password hashes cannot be exported, which makes leaving harder; a revoked access token still passes local validation until it expires, up to 60 minutes.
- **Rejected:** *Keycloak on EKS* avoids lock-in but adds a critical stateful system. *Custom authentication* carries too much security risk. *ALB-managed Cognito authentication* relies on browser sessions and redirects, which suit an API used by a single-page application poorly.

## 10. Static frontend on S3 and CloudFront

Serve the frontend from a private S3 bucket through CloudFront with WAF. Access uses origin access control (OAC).

- **Pros:** no servers; cached near users; the bucket is never public.
- **Cons:** no server-side rendering, which can weaken search indexing of product pages; cache rules need care.
- **Rejected:** *Server-side rendering on EKS* helps search indexing but adds a service. *An S3 website endpoint* cannot be used with OAC. *Origin access identity* is the legacy mechanism that AWS advises against.

## 11. CloudWatch with in-cluster Prometheus and Grafana

Use CloudWatch for AWS metrics and all logs. Run Prometheus and Grafana in the cluster, with 15 days of metric retention.

- **Pros:** the setup is visible as code and also runs locally; Kubernetes dashboards are widely available.
- **Cons:** Prometheus needs storage and memory; an outage of the cluster takes its own monitoring down.
- **Rejected:** *Amazon Managed Service for Prometheus and Managed Grafana* are the better production choice for a small team, but cannot run locally. *CloudWatch alone* is simpler but gives less Kubernetes detail.

Critical alarms (ALB errors, database health, dead-letter queue depth) are defined in CloudWatch, so they work when the cluster does not.

## 12. Expose the API directly through the ALB

`api.example.com` points to a public ALB with its own WAF web ACL. The AWS Load Balancer Controller creates the ALB from a Kubernetes Ingress, and ExternalDNS creates its DNS record.

- **Pros:** separate paths for static and API traffic; simple to follow and debug.
- **Cons:** two WAF web ACLs; the ALB is reachable from the internet; the browser needs CORS because the origins differ.
- **Rejected:** *CloudFront in front of the ALB* would hide the ALB, share one web ACL and remove CORS. It is a good later improvement, but couples both paths to one distribution. *API Gateway* adds throttling and usage plans at a per-request charge. *Gateway API* is supported by the controller, but one host with a few paths does not need it yet.

Terraform owns the web ACL and certificates. The Ingress refers to them by ARN.

## 13. One database cluster, one schema per service

Use one Aurora cluster and one database, with a schema and database role for each service. A role can access only its own schema.

- **Pros:** clear ownership at the cost of a single cluster; schemas can move to their own cluster later.
- **Cons:** services share capacity and failures; a bad query in one can slow the others.
- **Rejected:** *A cluster per service* isolates better, but multiplies cost for a dataset of a few gigabytes. *A shared schema* is easiest to start with and hardest to separate.

Cross-schema joins and foreign keys are not allowed.

## 14. Transactional outbox for order events

Write each event to an `outbox` table in the same transaction as the order change. A relay publishes it to SNS.

- **Pros:** an order cannot be confirmed without its event being recorded; SNS outages do not affect ordering.
- **Cons:** another Deployment to run; polling adds up to about a second of delay; events can be published twice.
- **Rejected:** *Publishing straight after commit* loses the event if the process stops in between. *Change data capture with Debezium* removes polling but brings in Kafka Connect or an equivalent.

## 15. Synchronous stock reservation with reconciliation

order-service calls catalog-service to reserve stock while the customer waits. A reconciler finishes orders left `PENDING`.

- **Pros:** customers normally learn at once whether the order succeeded; stock cannot be oversold; interrupted orders resolve themselves.
- **Cons:** ordering depends on catalog-service being available; the reconciler needs careful tests.
- **Rejected:** *A fully event-driven saga* decouples the services, but every order becomes asynchronous and harder to follow. *Letting order-service write stock directly* breaks schema ownership.

## 16. EKS Pod Identity for AWS access

Each workload has its own Kubernetes service account, linked to an IAM role through EKS Pod Identity.

- **Pros:** no static AWS keys; no OIDC provider or per-cluster trust policy; associations are visible in Terraform.
- **Cons:** needs an agent on every node; does not work on Fargate or Windows nodes.
- **Rejected:** *IAM roles for service accounts (IRSA)* works but needs more trust policy setup; keep it as a fallback for any add-on without Pod Identity support. *Node IAM roles* give every pod on a node the same access.

## 17. Kubernetes 1.36, not 1.37

Use Kubernetes 1.36 for the first implementation. EKS 1.37 is available, but KEDA 2.21, the latest release, lists tested versions only up to 1.36.

- **Pros:** every chosen controller lists 1.36 as supported or tested, except where [Versions](versions.md) notes otherwise.
- **Cons:** standard support ends sooner, on 2 August 2027 instead of 1 December 2027.
- **Rejected:** *1.37 now* would rely on an untested KEDA combination. *1.35* would shorten support for no benefit.

Move to 1.37 when a KEDA release lists it.

## 18. One AWS account for all environments

dev, staging and prod share one AWS account. Each has its own VPC, cluster, encryption key, IAM roles and Terraform state file.

- **Pros:** one account to set up and pay for; one state bucket, image registry and DNS zone; images need no copying between accounts.
- **Cons:** the account no longer separates prod from mistakes made in dev, so only IAM policies do. Service quotas are shared, including Cognito requests, SES sending and Elastic IPs. The published policies for Karpenter and the AWS Load Balancer Controller reach the whole account, so extra deny rules limit them to their own cluster. One gap remains: a compromised load balancer controller in dev could change which WAF protects a prod load balancer.
- **Rejected:** *one account per environment* isolates better and is what AWS recommends for production, but is more to manage. Choose it if this design were ever used for real customers.

Resource names start with `atlas-<env>`, pod roles accept only their own cluster, and each environment has its own administrator role.

## 19. Self-managed GitLab with a runner in each VPC

GitLab is self-managed. Each environment has one runner host in its private subnets, and jobs use that host's IAM role.

- **Pros:** AWS never needs to reach the GitLab server; no AWS keys are stored in GitLab; engineers can use the same host, through Session Manager, to reach the private Kubernetes API and install Argo CD.
- **Cons:** a host to patch in each environment. Every job on a runner shares its permissions and can read its token, so the prod runner must accept only protected branches, which is a GitLab setting. Engineers must use the host for port forwarding only, because a malicious job could spy on a shell session.
- **Rejected:** *GitLab OIDC* gives each job its own short-lived role, but AWS must be able to fetch the GitLab server's public keys over the internet. It is the better choice if the server is public. *Access keys stored in GitLab* are long-lived and easy to leak.

The runner can read AWS settings for `terraform plan -lock=false`, but not stored data, and it cannot apply changes. An engineer applies them.

## 20. Build images with rootless BuildKit

CI builds multi-architecture images with rootless BuildKit in the runner's unprivileged Docker executor. Only the runner that pushes images (dev) sets `seccomp=unconfined`. The Dockerfile runs its build steps on the build machine, so no emulation is needed.

- **Pros:** no privileged containers or Docker socket; one build produces Arm64 and x86-64 images; no extra AWS service.
- **Cons:** every job on the dev runner loses the seccomp filter, which widens the damage a malicious job could do. Build steps can reach the runner's IAM role. A dependency with native code would need emulation or a second builder.
- **Rejected:** *Docker-in-Docker* needs a privileged runner. *Kaniko* needs no runner change, but the original project is archived and it cannot build for another architecture without extra steps. *AWS CodeBuild* isolates builds well, but adds a second CI system. *A second runner only for builds* would confine the relaxed setting and is worth adding if others can open merge requests.
