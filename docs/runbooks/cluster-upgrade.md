# Cluster upgrade

One minor version at a time; dev, then staging, then prod, with a few days between. **A control plane cannot be downgraded.** [Access setup](README.md#get-access-first).

## 1. Before

- Check that KEDA, Karpenter, Argo CD and the load balancer controller support the target version, and update [versions.md](../versions.md). Upgrade controllers first if needed (versions are in `deploy/charts/argocd-apps/values.yaml`).
- Read the upgrade findings, and fix every `ERROR`:

```bash
aws eks list-insights --cluster-name atlas-$ENV --query 'insights[].[name,insightStatus.status]' --output table
```

- Confirm that all pods are healthy: `kubectl get pods -A | grep -Ev 'Running|Completed'`.

## 2. Control plane and add-ons

In `infra/environments/$ENV/main.tf`, add to the `platform` module:

```hcl
kubernetes_version = "1.37"
```

```bash
cd infra/environments/$ENV && terraform init
terraform plan -out=upgrade.tfplan     # expect an in-place cluster update, no replacement
terraform apply upgrade.tfplan
aws eks describe-addon-versions --kubernetes-version 1.37 --addon-name vpc-cni \
  --query 'addons[0].addonVersions[0].addonVersion'
```

Add-ons keep their version unless you set it in the `addon_versions` variable of `modules/eks`. Update each with `aws eks update-addon --cluster-name atlas-$ENV --addon-name <name> --addon-version <version>`, or pin it in Terraform.

## 3. Nodes

```bash
aws eks update-nodegroup-version --cluster-name atlas-$ENV --nodegroup-name system
aws eks wait nodegroup-active --cluster-name atlas-$ENV --nodegroup-name system
```

For Karpenter nodes, set `amiAlias` in `deploy/charts/cluster-config/values.yaml` to a release for the new version and merge it. Karpenter replaces nodes gradually, respecting disruption budgets. That file applies to all environments, so override it per environment if they differ for long.

## 4. Confirm

```bash
kubectl get nodes          # all on the new version and Ready
kubectl -n atlas get pods
kubectl -n argocd get applications
```
