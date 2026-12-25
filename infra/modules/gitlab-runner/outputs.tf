output "autoscaling_group_name" {
  description = "Auto Scaling group, used to find the instance for Session Manager."
  value       = aws_autoscaling_group.this.name
}

output "token_secret_name" {
  description = "Secret that must hold the runner token before the first boot."
  value       = aws_secretsmanager_secret.token.name
}

output "role_name" {
  description = "Runner IAM role name."
  value       = aws_iam_role.this.name
}
