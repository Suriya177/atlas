#!/usr/bin/env bash
# Runs every offline check. Needs Terraform and Docker, but no AWS account.
# Nothing here contacts AWS or changes real infrastructure.
set -uo pipefail
cd "$(dirname "$0")"

cache="${ATLAS_CACHE:-$HOME/.cache/atlas}"
export TF_PLUGIN_CACHE_DIR="${TF_PLUGIN_CACHE_DIR:-$cache/plugins}"
export TF_IN_AUTOMATION=1
mkdir -p "$cache/logs" "$TF_PLUGIN_CACHE_DIR"

tflint_image="ghcr.io/terraform-linters/tflint:v0.66.0"
trivy_image="${TRIVY_IMAGE:-aquasec/trivy:0.77.0}"

check_dir() {
  local dir="$1"
  export TF_DATA_DIR="$cache/data/${dir//\//-}"
  terraform -chdir="$dir" init -backend=false -input=false >/dev/null &&
    terraform -chdir="$dir" validate &&
    terraform -chdir="$dir" test
}

lint() {
  docker run --rm -v "$PWD:/data:ro" "$tflint_image" --recursive --config=/data/.tflint.hcl
}

scan() {
  docker run --rm -v "$PWD:/src:ro" -v "$cache/trivy:/root/.cache" "$trivy_image" \
    config --quiet --severity HIGH,CRITICAL --exit-code 1 --ignorefile /src/.trivyignore.yaml /src
}

declare -A pids
start() {
  local name="$1"
  shift
  "$@" >"$cache/logs/$name.log" 2>&1 &
  pids[$name]=$!
}

# The first init runs alone: Terraform's plugin cache is not safe for parallel
# downloads. After that, the other directories only read from it.
TF_DATA_DIR="$cache/data/bootstrap" terraform -chdir=bootstrap init -backend=false -input=false >/dev/null || exit 1

start fmt terraform fmt -check -recursive -diff
# CI runs these two as separate jobs, because its runners offer no Docker daemon.
if [[ -z ${ATLAS_SKIP_DOCKER:-} ]]; then
  start tflint lint
  start trivy scan
fi
start bootstrap check_dir bootstrap

for dir in modules/network modules/eks modules/cluster-controllers modules/gitlab-runner environments/*; do
  # Modules have no committed lock file, so borrow the shared one.
  [[ -f $dir/.terraform.lock.hcl ]] || cp bootstrap/.terraform.lock.hcl "$dir/"

  # Each provider process uses a lot of memory, so limit how many run together.
  while (($(jobs -rp | wc -l) >= ${ATLAS_JOBS:-4})); do wait -n; done
  start "${dir//\//-}" check_dir "$dir"
done

failed=0
for name in "${!pids[@]}"; do
  if wait "${pids[$name]}"; then
    echo "pass  $name"
  else
    echo "FAIL  $name (see $cache/logs/$name.log)"
    failed=1
  fi
done
exit "$failed"
