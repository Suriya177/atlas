# atlas

atlas is a small e-commerce application (users, products, orders, notifications) designed to run on AWS EKS, with all infrastructure defined as code. The design target is 1 million registered users.

**This is a code-only repository.** It will not be deployed to AWS or tested against real AWS services. The capacity, latency, availability and recovery figures are design estimates that nobody has measured. Local testing uses Docker, which checks application behaviour but not AWS capacity.

**Version:** v0.0. **New here?** Start with [e2e.md](e2e.md), which explains the whole project in one file.

**Status:** All phases are written: design, Terraform, services, frontend, Kubernetes delivery, pipelines, monitoring, runbooks and a 3D site. Nothing has been deployed, and the pipelines, alerts and runbooks have never run. See [infra/](infra/README.md), [deploy/](deploy/README.md), [ci/](ci/README.md) and the [runbooks](docs/runbooks/README.md). The [phase plan](docs/phase-plan.md) shows which checks are still open.

## The system in brief

- Browsers load a static frontend from S3 through CloudFront, and call the API through an Application Load Balancer.
- Three Node.js (TypeScript) API services run on EKS across three Availability Zones: `user-service`, `catalog-service` and `order-service`.
- Aurora PostgreSQL holds the data, reached through RDS Proxy. ElastiCache for Valkey caches catalog reads.
- Order events go through SNS and SQS to `notification-worker`, which sends email with SES and text messages with SNS.
- Terraform builds the AWS resources. GitLab CI builds images, and Argo CD deploys them with Helm.

## Documents

| Read | For |
|---|---|
| [System design](docs/system-design.md) | Components, diagrams, and request, event and delivery flows |
| [Decision records](docs/decisions.md) | What was chosen, its pros and cons, and what was rejected |
| [Capacity estimates](docs/capacity.md) | Traffic, pod, node, database, cache and queue sizing |
| [Data model and API](docs/data-and-api.md) | Tables, endpoints, events and the order state machine |
| [Security design](docs/security.md) | Identity, network, secrets, data protection and pipeline controls |
| [Reliability and disaster recovery](docs/reliability.md) | Objectives, failure behaviour, alerts, backup and recovery |
| [Cost drivers](docs/cost.md) | What the bill would depend on, without prices |
| [Runbooks](docs/runbooks/README.md) | What to do for each page, and for restore, upgrade, replay, recovery and rollback |
| [Phase plan](docs/phase-plan.md) | Work in each phase and its acceptance checks |
| [Versions and sources](docs/versions.md) | Checked facts, chosen versions, and unverified items |

Start with the system design. If two documents disagree, the decision records take precedence.

## Layout

```text
docs/       design documents
infra/      Terraform: bootstrap/, modules/, environments/{dev,staging,prod}
services/   user-service, catalog-service, order-service, notification-worker
frontend/   static single-page application
deploy/     Helm charts and Argo CD applications
ci/         GitLab CI jobs, included by .gitlab-ci.yml
tests/      Docker Compose setup and a k6 load script
site/       3D site that explains the system
```

For a visual tour, run the [3D site](site/README.md). It follows requests through the system and simulates scaling and failures.

## Conventions

- Use placeholders only: `example.com`, account ID `111122223333`, and `gitlab.example.com`. The region is `ap-south-1`. Never commit real account IDs, credentials or personal data.
- Nothing in this repository should run `terraform apply` against a real account.
