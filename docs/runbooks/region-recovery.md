# Region recovery

For the loss of `ap-south-1`. Expect to lose up to 24 hours of data and to take 8 to 12 hours or more. Only prod is copied, to `ap-south-2`.

## Prepare now, not during an outage

**This repository cannot yet build prod in a second region.** Until the following exist, the estimate above does not hold.

- A root `infra/environments/recovery` for `ap-south-2`. A copy of prod is not enough: IAM role names, S3 bucket names, CloudFront aliases and Route 53 records are global and already taken.
- A state bucket in `ap-south-2`. The current one is in `ap-south-1`.
- `deploy/environments/recovery/`, with its `env.yaml` and a root application.
- SES identity, production access, SMS registration and service quotas in `ap-south-2`.
- Somewhere outside `ap-south-1` to reach GitLab, the repository and these runbooks.

## Recover

1. **Decide.** Confirm on the AWS Health Dashboard that the region, not just this system, is down, and that waiting is worse than losing data. One person makes this call.
2. **Find the newest copy:**

```bash
export AWS_REGION=ap-south-2
aws backup list-recovery-points-by-backup-vault --backup-vault-name atlas-prod-recovery \
  --query 'reverse(sort_by(RecoveryPoints,&CreationDate))[:3].[CreationDate,RecoveryPointArn]' --output table
```

3. **Apply Terraform** for the recovery root.
4. **Restore the database** from that recovery point, then create an instance as in [database restore](database-restore.md):

```bash
aws rds restore-db-cluster-from-snapshot --db-cluster-identifier atlas-recovery \
  --snapshot-identifier <RecoveryPointArn> --engine aurora-postgresql \
  --db-subnet-group-name <subnet group> --vpc-security-group-ids <security group> \
  --kms-key-id <ap-south-2 key> --enable-iam-database-authentication
```

5. **Install Argo CD and sync**, following [deploy/README.md](../../deploy/README.md#install-order). Images are already replicated; change `registry` to `ap-south-2`.
6. **Users.** The Cognito user pool is not copied. Create a new one, import users from `users.profile`, and require password resets. Their IDs change, so map old to new IDs in the database before opening sign-in.
7. **Check** sign-in, browsing, one order and its email.
8. **Change DNS** for `api`, `app` and `auth` to the new resources.

Tell users that recent orders may be missing and some notifications may repeat. Going back to `ap-south-1` is a planned second migration; do not let the old database take writes again.
