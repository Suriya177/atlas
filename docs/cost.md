# Cost drivers

This document lists what the bill would depend on. It contains no prices, because none were verified. Before any real deployment, put these quantities into the [AWS Pricing Calculator](https://calculator.aws/) for the chosen region.

## Production at normal load

The order is a judgement about relative size, not a calculation.

| Rank | Driver | Charged by | Planned quantity |
|---:|---|---|---|
| 1 | Aurora | Instance hours, storage, I/O, backups | 2 instances of 4 vCPU, 32 GiB |
| 2 | EC2 nodes | Instance hours | 3 system nodes, plus 3 to 7 application nodes |
| 3 | NAT gateways | Hours and data processed | 3 |
| 4 | SMS | Message and destination country | About 30,000 per month |
| 5 | Cognito | Monthly active users and feature plan | Depends on active users, not the 1M registered |
| 6 | Interface VPC endpoints | Hours per AZ and data | About 7 endpoints in 3 AZs |
| 7 | ElastiCache | Node hours | 2 nodes |
| 8 | CloudWatch | Log volume ingested, metrics, alarms | About 5 GB of request logs per day at 1 KB each |
| 9 | CloudFront and ALB | Data transfer, requests, load balancer capacity units | Depends on page and image size |
| 10 | RDS Proxy | Database vCPU hours | 8 vCPU |
| 11 | EKS control plane | Hours per cluster | 1 per environment |
| 12 | WAF, Route 53, KMS, Secrets Manager, ECR | Mixed | Small individually |
| 13 | SNS, SQS, SES | Requests and emails | About 300,000 emails per month |

SMS could rank first or near last. It depends on the destination country and how many users opt in, so check it early. Log volume and data transfer between AZs are easy to underestimate.

## Smaller environments

| Setting | dev | staging | prod |
|---|---|---|---|
| NAT gateways | 1 | 1 | 3 |
| Aurora | 1 small instance | 1 writer, 1 reader, small | 1 writer, 1 reader, up to 3 readers |
| Valkey | 1 small node | 2 small nodes | 2 nodes |
| Replicas | 1 | 2 | 3 or more |
| Application nodes | Spot | Spot | On-Demand; Spot for the worker |
| Interface endpoints | None; use NAT | None; use NAT | About 7 |

## Ways to reduce cost

- Use Graviton instances, and remove unused dev capacity outside working hours.
- After usage is stable, buy Savings Plans for nodes and reserved capacity for databases.
- Compare Aurora Standard with I/O-Optimized once real I/O is known.
- Set log retention explicitly: 7 days in dev, 14 in staging and 30 in prod. Sample successful request logs.
- Keep Kubernetes within standard support, because EKS extended support costs more per cluster hour.
- Set AWS Budgets alerts, and tag resources with `project`, `environment` and `service`.

## Cheaper designs

If cost mattered more than demonstrating this platform, ECS on Fargate with RDS PostgreSQL Multi-AZ and SQS could probably serve this load with fewer fixed costs. It would remove the EKS control plane, system nodes, RDS Proxy and most add-ons.
