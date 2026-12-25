output "global_certificate_arn" {
  description = "Certificate in us-east-1 for CloudFront and Cognito."
  value       = aws_acm_certificate_validation.this["global"].certificate_arn
}

output "api_certificate_arn" {
  description = "Regional certificate for the API Ingress."
  value       = aws_acm_certificate_validation.this["regional"].certificate_arn
}

output "api_web_acl_arn" {
  description = "Web ACL for the API Ingress."
  value       = aws_wafv2_web_acl.this["api"].arn
}

output "frontend_bucket" {
  description = "Bucket for the built frontend."
  value       = aws_s3_bucket.frontend.bucket
}

output "frontend_bucket_arn" {
  description = "Frontend bucket ARN."
  value       = aws_s3_bucket.frontend.arn
}

output "distribution_id" {
  description = "CloudFront distribution ID."
  value       = aws_cloudfront_distribution.frontend.id
}

output "distribution_arn" {
  description = "CloudFront distribution ARN."
  value       = aws_cloudfront_distribution.frontend.arn
}
