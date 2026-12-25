output "identity_arn" {
  description = "SES identity ARN."
  value       = aws_sesv2_email_identity.this.arn
}

output "configuration_set_name" {
  description = "SES configuration set."
  value       = aws_sesv2_configuration_set.this.configuration_set_name
}

output "configuration_set_arn" {
  description = "SES configuration set ARN."
  value       = aws_sesv2_configuration_set.this.arn
}
