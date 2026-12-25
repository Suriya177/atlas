variable "cluster_name" {
  description = "EKS cluster name."
  type        = string
}

variable "environment" {
  description = "Environment name. Limits which secrets can be read."
  type        = string
}

variable "region" {
  description = "AWS region."
  type        = string
}

variable "account_id" {
  description = "AWS account ID."
  type        = string
}

variable "node_role_arn" {
  description = "Node IAM role that Karpenter may pass to new instances."
  type        = string
}

variable "kms_key_arn" {
  description = "KMS key that encrypts this environment's secrets and logs."
  type        = string
}

variable "log_retention_days" {
  description = "Days to keep application logs."
  type        = number
}

variable "vpc_id" {
  description = "The cluster's VPC. The load balancer controller can change security groups only here."
  type        = string
}
