#!/bin/sh
# Lints every chart and renders it for each environment. Usage: ci/render.sh OUTPUT_DIR
set -eu
out="${1:?output directory}"
cd "$(dirname "$0")/.."

for env in dev staging prod; do
  e="deploy/environments/$env"
  mkdir -p "$out/$env"

  render() {
    name="$1"
    chart="$2"
    shift 2
    helm lint "$chart" "$@" >/dev/null || { helm lint "$chart" "$@"; exit 1; }
    helm template "$name" "$chart" "$@" >"$out/$env/$name.yaml"
  }

  render app-base deploy/charts/app-base -f "$e/env.yaml" -f "$e/images.yaml"
  render cluster-config deploy/charts/cluster-config -f "$e/env.yaml"
  render argocd-apps deploy/charts/argocd-apps -f "$e/env.yaml"
  render monitoring deploy/monitoring -f "$e/env.yaml"
  for workload in user-service catalog-service order-service outbox-relay notification-worker; do
    render "$workload" deploy/charts/service -f "deploy/services/$workload.yaml" \
      -f "$e/env.yaml" -f "$e/images.yaml" -f "$e/services/$workload.yaml"
  done
done
