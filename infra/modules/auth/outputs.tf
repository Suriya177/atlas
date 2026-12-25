output "user_pool_id" {
  description = "User pool ID."
  value       = aws_cognito_user_pool.this.id
}

output "user_pool_arn" {
  description = "User pool ARN."
  value       = aws_cognito_user_pool.this.arn
}

output "client_id" {
  description = "App client ID for the frontend and token checks."
  value       = aws_cognito_user_pool_client.web.id
}

output "issuer" {
  description = "Token issuer that services expect."
  value       = "https://${aws_cognito_user_pool.this.endpoint}"
}
