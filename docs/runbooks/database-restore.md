# Database restore

For damaged or deleted data. A failed instance needs no restore: Aurora fails over by itself. Point-in-time restore always makes a **new** cluster. Backups go back 35 days in prod, 7 in staging and 1 in dev. [Access setup](README.md#get-access-first).

## 1. Restore into a new cluster

Pick a UTC time just before the damage. This does not touch the running database.

```bash
export WHEN=2026-01-01T10:00:00Z NEW=atlas-$ENV-restore
read -r SUBNETS SG PARAMS KEY CLASS < <(echo \
  $(aws rds describe-db-clusters --db-cluster-identifier atlas-$ENV --output text \
     --query 'DBClusters[0].[DBSubnetGroup,VpcSecurityGroups[0].VpcSecurityGroupId,DBClusterParameterGroup,KmsKeyId]') \
  $(aws rds describe-db-instances --db-instance-identifier atlas-$ENV-0 --query 'DBInstances[0].DBInstanceClass' --output text))

aws rds restore-db-cluster-to-point-in-time --source-db-cluster-identifier atlas-$ENV \
  --db-cluster-identifier $NEW --restore-to-time "$WHEN" --db-subnet-group-name "$SUBNETS" \
  --vpc-security-group-ids "$SG" --db-cluster-parameter-group-name "$PARAMS" --kms-key-id "$KEY" \
  --enable-iam-database-authentication
aws rds create-db-instance --db-instance-identifier $NEW-0 --db-cluster-identifier $NEW \
  --engine aurora-postgresql --db-instance-class "$CLASS"
aws rds wait db-instance-available --db-instance-identifier $NEW-0
aws rds modify-db-cluster --db-cluster-identifier $NEW --manage-master-user-password --apply-immediately
```

Connect to it as in the access setup, with `$NEW` as the cluster identifier, and check the data.

## 2a. Copy some rows back (preferred)

Export only the damaged rows from the restored cluster with `\copy (SELECT ...) TO 'rows.csv' CSV`, and load them into the live one inside a transaction. Run both from one psql pod so the file never leaves the cluster. Orders written since `$WHEN` are kept.

## 2b. Replace the whole database

**Everything written after `$WHEN` is lost, and the API is down meanwhile.**

1. Stop Argo CD from undoing your changes, then stop all writers:

```bash
for app in root atlas; do kubectl -n argocd patch application $app --type merge -p '{"spec":{"syncPolicy":{"automated":null}}}'; done
kubectl -n atlas annotate scaledobject notification-worker autoscaling.keda.sh/paused-replicas=0 --overwrite
kubectl -n atlas scale deploy user-service catalog-service order-service outbox-relay --replicas=0
```

2. Swap the names. Prod has deletion protection, which does not block renaming.

```bash
rename_cluster() { aws rds modify-db-cluster --db-cluster-identifier $1 --new-db-cluster-identifier $2 --apply-immediately; }
rename_instance() { aws rds modify-db-instance --db-instance-identifier $1 --new-db-instance-identifier $2 --apply-immediately; }
aws rds deregister-db-proxy-targets --db-proxy-name atlas-$ENV --db-cluster-identifiers atlas-$ENV
rename_cluster atlas-$ENV atlas-$ENV-old;   rename_instance atlas-$ENV-0 atlas-$ENV-old-0
# Wait until both renames finish, then:
rename_cluster $NEW atlas-$ENV;             rename_instance $NEW-0 atlas-$ENV-0
aws rds register-db-proxy-targets --db-proxy-name atlas-$ENV --db-cluster-identifiers atlas-$ENV
```

In prod, also create a reader: `aws rds create-db-instance --db-instance-identifier atlas-prod-1 ...` as above.

3. Point Terraform at the new cluster, then apply. The apply updates the IAM login permissions, which name the cluster's internal ID. **Read the plan: it must not replace or destroy a database.**

```bash
cd infra/environments/$ENV && terraform init
C='module.platform.module.data.aws_rds_cluster.this'
I='module.platform.module.data.aws_rds_cluster_instance.this'
terraform state rm "$C" "$I"
terraform import "$C" atlas-$ENV
terraform import "${I}[0]" atlas-$ENV-0     # and [1] atlas-$ENV-1 in staging and prod
terraform plan -out=restore.tfplan && terraform apply restore.tfplan
```

4. Restart, then check an order end to end:

```bash
kubectl apply -f deploy/argocd/root-$ENV.yaml   # restores automatic sync and replicas
kubectl -n atlas scale deploy user-service catalog-service order-service --replicas=3
kubectl -n atlas scale deploy outbox-relay --replicas=2
kubectl -n atlas annotate scaledobject notification-worker autoscaling.keda.sh/paused-replicas-
```

Some notifications may repeat. Delete the `-old` cluster only after the data is confirmed; remove its deletion protection first.
