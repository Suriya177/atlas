# Security design

This is a design, not an assessed or certified system. Controls apply once the later phases implement them.

## Main risks and controls

| Risk | Controls |
|---|---|
| Account takeover | Cognito password policy and optional MFA (required for admins); WAF rate limits; short-lived tokens |
| Reading another user's data | Services take the user ID from the token, never from the request; `404` for other users' orders |
| Injection and malformed input | Parameterised SQL; schema validation on every request; WAF managed rules |
| A compromised pod | One IAM role and database role per service; NetworkPolicies; non-root, read-only containers |
| A leaked credential | No static AWS keys; secrets in Secrets Manager; secret scanning in CI |
| A malicious dependency or image | Lockfiles; dependency and image scans; deployment by digest |
| Traffic floods | CloudFront and ALB behind WAF rate rules; AWS Shield Standard; bounded autoscaling |
| SMS fraud | SMS only to verified numbers of opted-in users; account spending limit; daily limit per user |

## Users and tokens

- The frontend uses the authorization code flow with PKCE. Its Cognito app client has no secret.
- Access tokens last 60 minutes and stay in memory. Refresh tokens rotate and are kept in session storage. A script injection attack could read them, so the frontend also sets a strict Content Security Policy and loads no third-party scripts.
- Services check the token's signature, issuer, expiry, `client_id` and `token_use`. They cache Cognito's public keys.
- The `admin` group is checked in the service, not only in the frontend.

## Calls between services

Internal endpoints use two controls:

1. A NetworkPolicy allows only the named caller to reach port 8081. Prometheus is allowed as well, for metrics.
2. The caller sends a projected Kubernetes service account token with the target service as its audience. The receiver verifies it against the cluster's public keys and checks the service account name.

A service mesh with mutual TLS was rejected as too much machinery for three internal endpoints. As a result, traffic between pods is not encrypted by the application. That is a known limitation.

## AWS access

| Identity | Access |
|---|---|
| user-service | Its database user; `AdminGetUser` and `AdminDeleteUser` on the user pool |
| catalog-service | Its database user; its Valkey user |
| order-service | Its database user |
| Outbox relay | The order-service database user; publish to the order events topic |
| notification-worker | Its database user; receive and delete on its queue; send from the verified SES identity; publish SMS |
| Controllers | Only the published policy each one needs |
| GitLab CI | The runner host's role: it reads resource settings and its own environment's Terraform state, not stored data, and cannot apply changes. It can also publish the frontend, and the dev runner can push images |
| Engineers | IAM Identity Center; a separate admin role per environment, and a read-only role for normal use in prod |

Workload roles use EKS Pod Identity ([decision 16](decisions.md#16-eks-pod-identity-for-aws-access)). Nodes require IMDSv2 with a hop limit of 1, which stops ordinary pods from using the node's role.

## Network

- Only the ALB and NAT gateways are in public subnets. The data subnets have no internet route.
- Security groups allow: internet to ALB on 443, ALB to pods on 8080 (and on 8081 for health checks only), pods to RDS Proxy on 5432, proxy to Aurora on 5432, and pods to Valkey on 6379. Migration Jobs may also reach Aurora directly.
- NetworkPolicies deny ingress and egress by default in the application namespace, then allow the listed paths and DNS.
- The EKS API endpoint is private in every environment. Engineers reach it through the runner host with Session Manager.

**WAF rules on both web ACLs:** AWS managed common, known-bad-input and IP reputation rule groups, plus a rate limit per IP address. The ALB web ACL adds the SQL injection rule group and a stricter limit on `POST /v1/orders`. New rules start in count mode.

Anyone who can edit an Ingress could remove its WAF association, so only Argo CD may change Ingress resources in staging and prod.

## Secrets and encryption

- Services authenticate to RDS Proxy with short-lived IAM tokens. The proxy signs in to Aurora the same way, so the services have no database passwords.
- The External Secrets Operator copies any remaining secrets into Kubernetes. EKS encrypts Kubernetes secrets with a KMS key.
- Terraform must not write secret values to state. Aurora manages its own master password in Secrets Manager.
- Aurora, ElastiCache, SQS, SNS, EBS volumes, CloudWatch Logs and backups are encrypted with KMS. The Karpenter interruption queue uses SQS-managed keys, because it holds no application data. The frontend bucket uses S3-managed keys, because its files are public anyway.
- TLS is required for browsers, RDS Proxy, Aurora, Valkey and AWS APIs. The ALB and CloudFront accept TLS 1.2 or later. The ALB connects to pods over HTTP inside the VPC.

## Personal data

| Data | Stored in | Handling |
|---|---|---|
| Email, phone | Cognito, `users.profile` | Never logged or placed in events |
| Shipping address | `orders.order` | Returned only to the owner and admins |
| User ID | All services | Allowed in logs and events |

Deleting an account removes the Cognito user and erases contact fields. Orders keep an address until retention ends. Whether that satisfies a particular privacy law needs legal advice. Test data must be synthetic.

## Kubernetes and pipeline

- The application namespace enforces the Pod Security Standards `restricted` profile.
- Containers run as non-root with a read-only root filesystem, no added capabilities, and CPU requests and memory limits.
- CI runs secret, dependency, Terraform, Kubernetes manifest and image scans. High or critical findings with an available fix block the merge.
- ECR tags are immutable, and Helm values refer to image digests.
- The main branch is protected and needs a review. Promotion to prod needs a second reviewer.
- CloudTrail, GuardDuty and EKS audit logs are enabled. CloudTrail and GuardDuty cover the shared account and are set up in `infra/environments/shared`.
