output "role_arns" {
  description = "IAM role ARN for each workload."
  value       = { for key, role in module.role : key => role.role_arn }
}
