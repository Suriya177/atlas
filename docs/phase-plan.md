# Phase plan

Each phase ends with a review before the next begins. "Validated" means checked locally, without an AWS account. Commits and pushes happen only when the project owner asks.

## Summary

| Phase | Result | Depends on |
|---|---|---|
| 0 | Design documents | None |
| 1 | Terraform for network, EKS and IAM | 0 |
| 2 | Terraform for data, messaging, identity, storage, CDN and DNS | 1 |
| 3 | Services and frontend, running in Docker | 0 (can overlap with 1 and 2) |
| 4 | Helm charts, Argo CD and autoscaling | 1, 2, 3 |
| 5 | Pipelines, monitoring and runbooks | 4 |
| 6 | 3D explanation site | 5 |

## Phase 0: design

**Deliver:** this documentation.

**Accept when:**
- [x] The open questions below have answers or accepted defaults.
- [x] Decisions 12 to 17 have been reviewed.
- [x] All Mermaid diagrams parse and all relative links resolve.

## Phase 1: network, EKS and IAM

**Deliver:** `infra/bootstrap`; modules for the VPC, EKS, controller IAM and GitLab runners; roots for dev, staging and prod; a variable and output reference for each module.

**Accept when:**
- [ ] `terraform fmt -check` and `terraform validate` pass for every root.
- [ ] `tflint` and a security scanner report no high-severity findings, or each exception is explained.
- [ ] `terraform test` with mocked providers checks subnet layout, private nodes, NAT count per environment and secret encryption.
- [ ] No IAM policy combines wildcard actions with wildcard resources, except documented controller policies.
- [ ] No real account ID, domain or credential is present.

A real `terraform plan` needs AWS credentials, so it is outside these checks.

## Phase 2: data, messaging and edge

**Deliver:** IAM roles for the services, ExternalDNS and KEDA; modules for Aurora and RDS Proxy, ElastiCache, SNS and SQS, SES, Cognito, S3 and CloudFront, WAF, ACM, Route 53, ECR, KMS, backups and CloudWatch alarms.

**Accept when:**
- [ ] All Phase 1 static checks pass for the new modules.
- [ ] Tests confirm that data stores are private and encrypted, the frontend bucket is private with OAC, both dead-letter queues exist, and prod has deletion protection.
- [ ] The CloudFront and Cognito domain certificates use a `us-east-1` provider.
- [ ] Outputs cover every value the Helm charts need.
- [ ] No secret value appears in configuration or outputs.

## Phase 3: services and frontend

**Deliver:** three API services, the outbox relay, the worker, database migrations, OpenAPI files, the frontend, and a Docker Compose setup. Compose runs PostgreSQL and Valkey, with local stand-ins for SNS and SQS, email, SMS and the token issuer. The stand-ins are chosen in this phase.

**Accept when:**
- [ ] One documented command starts everything, and a browser can place an order.
- [ ] A confirmed order produces one captured email.
- [ ] Integration tests cover a repeated idempotency key, simultaneous orders for the last item, catalog-service being down, a late reservation after cancellation, a duplicate event, and a message reaching the dead-letter queue.
- [ ] Browsing still works with Valkey stopped.
- [ ] A user cannot read another user's order, and a non-admin cannot edit products.
- [ ] Images run as non-root and build for Arm64 and x86-64.
- [ ] A k6 script models the assumed traffic. Its local results are labelled as unrelated to AWS capacity.

## Phase 4: Kubernetes delivery

**Deliver:** a shared Helm chart with values for each service and environment; Argo CD applications; KEDA, Karpenter, the AWS Load Balancer Controller, ExternalDNS and External Secrets configuration; NetworkPolicies.

**Accept when:**
- [ ] `helm lint` passes, and rendered manifests validate against Kubernetes 1.36 schemas, including custom resources.
- [ ] Policy checks confirm the `restricted` profile, resource requests, probes, disruption budgets and zone spread.
- [ ] The services install in a local kind cluster and pass a smoke test, using local replacements for AWS integrations.
- [ ] Argo CD syncs the local environment from Git.
- [ ] HPA scales a service in kind. Karpenter and the ALB are checked as manifests only.

## Phase 5: pipelines, monitoring and runbooks

**Deliver:** GitLab CI pipelines; dashboards and alert rules; runbooks for each paging alert, restore, cluster upgrade, dead-letter queue replay and region recovery.

**Accept when:**
- [ ] GitLab's CI linter accepts the configuration.
- [x] Every job that would change AWS is manual, and disabled unless a variable is set.
- [ ] Commits that change only `deploy/` do not start an image build.
- [ ] `promtool` checks pass, with unit tests for each paging rule. (`promtool check rules` passes; no unit tests are written.)
- [ ] Dashboards load in local Grafana.
- [ ] Every paging alert links to a runbook with steps that can be followed without prior knowledge. (The links and runbooks exist; nobody has followed them.)

**Status:** written, not run. No pipeline has run on a GitLab server, so the `rules:changes` behaviour and the CI linter check are unconfirmed. Dashboards have not been loaded in Grafana.

**Deliberately skipped, from earlier phases:** integration tests (Phase 3), installing the services in a local kind cluster (Phase 4) and a local Argo CD sync (Phase 4). The HPA check in kind depends on these and was not done either.

## Phase 6: 3D site

**Delivered:** [`site/`](../site/README.md), a static React and Three.js site that follows six requests from start to response, simulates traffic, scaling and failures, and shows the "untested design" notice. Its facts come from these documents, so update both together.

## Questions and answers

Questions 1, 2 and 7 were answered before Phase 1. The others use the default unless changed.

| # | Question | Answer or default |
|---:|---|---|
| 1 | Which AWS region should the code use? | **Answered:** `ap-south-1` |
| 2 | Is one AWS account per environment right, or should all three share one? | **Answered:** one shared account |
| 3 | Is losing up to 24 hours of data in a regional outage acceptable? | Yes, for this project |
| 4 | Should payment stay out of scope? | Yes; orders are confirmed when stock is reserved |
| 5 | Which countries would receive SMS? | None chosen; it affects registration and cost |
| 6 | Which frontend framework is preferred? | React with Vite |
| 7 | Is GitLab self-managed or GitLab.com? | **Answered:** self-managed |
