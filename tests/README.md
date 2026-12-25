# Local environment

Runs the whole application in Docker. Nothing here reaches AWS, and every user, password and key is synthetic.

From the repository root:

```sh
docker compose -f tests/docker-compose.yml up --build
```

| Address | What |
|---|---|
| http://localhost:3000 | Shop. Sign in with one of the two test users; no password |
| http://localhost:8025 | Captured email and SMS (Mailpit) |
| http://localhost:8080 | API, routed like the load balancer |
| http://localhost:9000 | Local token issuer |

| In AWS | Locally |
|---|---|
| Aurora, ElastiCache | PostgreSQL, Valkey |
| SNS, SQS | Moto server |
| SES, SNS SMS | Mailpit |
| Cognito, service account tokens | `stand-ins/issuer.mjs` |
| CloudFront, ALB | nginx |

Unit tests: `cd services && npm ci && npm test`.

Load script (local results say nothing about AWS capacity):

```sh
docker compose -f tests/docker-compose.yml --profile load run --rm k6
```

Reset everything: `docker compose -f tests/docker-compose.yml down -v`.
