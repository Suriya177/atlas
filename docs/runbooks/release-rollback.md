# Release rollback

Argo CD runs what `deploy/` says, so rolling back is a Git revert. Do not use `kubectl rollout undo`: Argo CD reverts it.

## Services

```bash
git fetch && git switch -c rollback origin/main
git log --oneline -5 -- deploy/environments/$ENV/images.yaml
git revert --no-edit <commit>          # add -m 1 for a merge commit
git push -u origin rollback            # open a merge request into main and merge it
```

Argo CD syncs within about 3 minutes. To watch, after the [access setup](README.md#get-access-first):

```bash
kubectl -n argocd get application atlas -w
kubectl -n atlas rollout status deploy/<service>
```

Revert the source change under `services/` too, or the next build ships it again.

## Database migrations

They are not reverted. Each one must work with the previous version, so the old images run against the new schema. If a migration damaged data, use [database restore](database-restore.md). To undo a schema change, write a new migration.

## Frontend

In GitLab, open the last good pipeline and retry its `frontend-<env>` job. Build artifacts are kept for 30 days; after that, revert the source and deploy again.
