variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "environment" {
  description = "Environment name."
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

variable "vpc_id" {
  description = "VPC that holds the runner."
  type        = string
}

variable "subnet_ids" {
  description = "Private subnets for the runner. They need a route to GitLab."
  type        = list(string)
}

variable "cluster_security_group_id" {
  description = "EKS cluster security group, opened to this host on port 443."
  type        = string
}

variable "gitlab_url" {
  description = "Address of the self-managed GitLab server."
  type        = string

  validation {
    condition     = startswith(var.gitlab_url, "https://")
    error_message = "gitlab_url must use https."
  }
}

variable "instance_type" {
  description = "Arm64 instance type."
  type        = string
}

variable "concurrent_jobs" {
  description = "Jobs the runner may run at once."
  type        = number
  default     = 2
}

variable "kms_key_arn" {
  description = "KMS key that encrypts the runner token."
  type        = string
}

variable "state_bucket" {
  description = "Terraform state bucket. The runner can read only this environment's state."
  type        = string
}

variable "secret_recovery_days" {
  description = "Days a deleted runner token secret can be restored. Zero deletes it at once."
  type        = number
  default     = 30
}

variable "allow_image_builds" {
  description = "Let job containers run rootless BuildKit, which needs seccomp=unconfined. Applies to every job."
  type        = bool
  default     = false
}
