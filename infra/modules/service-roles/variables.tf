variable "cluster_name" {
  description = "EKS cluster name."
  type        = string
}

variable "region" {
  description = "AWS region."
  type        = string
}

variable "kms_key_arn" {
  description = "Environment KMS key."
  type        = string
}

variable "proxy_dbuser_arn" {
  description = "ARN prefix for database logins through RDS Proxy."
  type        = string
}

variable "cluster_dbuser_arn" {
  description = "ARN prefix for direct database logins."
  type        = string
}

variable "valkey_connect_arns" {
  description = "ARNs for elasticache:Connect."
  type        = list(string)
}

variable "topic_arn" {
  description = "Order events topic."
  type        = string
}

variable "queue_arn" {
  description = "Notifications queue."
  type        = string
}

variable "user_pool_arn" {
  description = "Cognito user pool."
  type        = string
}

variable "email_arns" {
  description = "SES identity and configuration set."
  type        = list(string)
}

variable "email_from" {
  description = "Only sender address the worker may use."
  type        = string
}

variable "zone_arn" {
  description = "Route 53 zone that ExternalDNS updates."
  type        = string
}

variable "api_host" {
  description = "Only host name that ExternalDNS may manage."
  type        = string
}
