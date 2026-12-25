# Pipelines

`.gitlab-ci.yml` at the root of this folder includes these files. **None of it has run on a GitLab server.** This folder must be the root of its own GitLab project.

| File | Jobs |
|---|---|
| `checks.yml` | Build and unit tests, Terraform fmt, validate and test, `tflint`, secret, dependency, Terraform and manifest scans, Helm lint and render |
| `plan.yml` | `terraform plan -lock=false` per environment. There is no apply job |
| `images.yml` | Merge requests: build and scan. Default branch: multi-arch build, push to ECR, scan by digest |
| `promote.yml` | Commit dev digests to `deploy/`; promotion merge requests to staging and prod |
| `frontend.yml` | Sync the frontend to S3 and invalidate CloudFront |

## CI/CD variables

Nothing that changes AWS or Git exists in a pipeline until its variable is `true`, and those jobs are manual. Mark the variables **protected**.

| Variable | Use |
|---|---|
| `ATLAS_AWS_ACCOUNT_ID` | Replaces the placeholder `111122223333` |
| `ATLAS_ENABLE_PLAN` | Adds the plan jobs (read-only, not manual). Needs an applied environment |
| `ATLAS_ENABLE_IMAGE_PUSH` | Adds `image-push` and `image-scan` |
| `ATLAS_ENABLE_GIT_PUSH` | Adds `bump-dev` and the promotion jobs |
| `ATLAS_GIT_TOKEN` | Masked, protected project access token with `write_repository` |
| `ATLAS_ENABLE_FRONTEND_DEPLOY` | Adds the frontend deploy jobs |
| `ATLAS_CLIENT_ID` | Cognito app client ID, scoped to `dev`, `staging` or `prod` |
| `ATLAS_DISTRIBUTION_ID` | CloudFront distribution ID, scoped the same way |

## Runner and project settings

- Register one runner per environment with the tags `atlas-dev`, `atlas-staging` and `atlas-prod`. Tags are set in GitLab when the runner is created.
- Mark the staging and prod runners **protected**. The dev runner also runs merge request jobs, so anyone who can open a merge request can use its role, including ECR push.
- The dev runner needs `seccomp=unconfined` for BuildKit. `infra/modules/gitlab-runner` sets it where `runner_pushes_images` is true; this replaces the runner host when applied. On an existing host, add `security_opt = ["seccomp=unconfined"]` under `[runners.docker]` in `/etc/gitlab-runner/config.toml`.
- Protect the default branch. `bump-dev` commits to it directly, so the token's user must be allowed to push there. Everyone else goes through merge requests.
- Require two approvals for merge requests that change `deploy/environments/prod/`, using Code Owners if your GitLab tier has them.

## Releases

1. Merge a change under `services/`. Run all `image-push` jobs, then `bump-dev`. Argo CD updates dev.
2. In the pipeline for the bump commit, run `promote-staging`, then review and merge the request.
3. In the pipeline for that merge, run `promote-prod`, then review and merge.

[Release rollback](../docs/runbooks/release-rollback.md) covers going back.
