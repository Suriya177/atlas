output "kms_key_arn" {
  description = "Environment encryption key."
  value       = aws_kms_key.this.arn
}

output "network" {
  description = "VPC and subnet IDs, and the NAT gateway count."
  value       = module.network
}

output "cluster" {
  description = "Cluster and node role details used by Helm and Phase 2."
  value       = module.eks
}

output "controllers" {
  description = "Values for the controller Helm charts."
  value       = module.controllers
}

output "runner" {
  description = "GitLab runner details."
  value       = module.runner
}
output "application" {
  description = "Values for the service Helm charts, frontend build and pipelines."
  value = {
    domain   = var.domain
    data     = module.data
    messages = module.messaging
    auth     = module.auth
    edge     = module.edge
    email    = module.email
    alerts   = module.alarms.topic_arn
  }
}
