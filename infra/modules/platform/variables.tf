variable "environment" {
  description = "Environment name: dev, staging or prod."
  type        = string

  validation {
    condition     = contains(["dev", "staging", "prod"], var.environment)
    error_message = "environment must be dev, staging or prod."
  }
}

variable "account_id" {
  description = "AWS account ID, shared by all environments."
  type        = string
}

variable "region" {
  description = "AWS region."
  type        = string
}

variable "availability_zones" {
  description = "Three Availability Zones in the region."
  type        = list(string)
}

variable "vpc_cidr" {
  description = "VPC range. Must differ between environments."
  type        = string
}

variable "nat_gateway_per_az" {
  description = "One NAT gateway per zone (true) or one for the environment (false)."
  type        = bool
}

variable "interface_endpoint_services" {
  description = "AWS services reached through interface VPC endpoints instead of NAT."
  type        = set(string)
  default     = []
}

variable "kubernetes_version" {
  description = "Kubernetes minor version."
  type        = string
  default     = "1.36"
}

variable "kubernetes_api_public_cidrs" {
  description = "Ranges allowed to reach a public Kubernetes API endpoint. Empty keeps it private."
  type        = list(string)
  default     = []
}

variable "cluster_admin_role_arns" {
  description = "IAM roles with Kubernetes administrator access."
  type        = set(string)
}

variable "cluster_viewer_role_arns" {
  description = "IAM roles with read-only Kubernetes access."
  type        = set(string)
  default     = []
}

variable "system_node_group" {
  description = "Size of the node group for cluster components."
  type = object({
    instance_types = list(string)
    min_size       = number
    max_size       = number
  })
}

variable "deletion_protection" {
  description = "Protect the cluster from deletion, and keep deleted secrets recoverable for 30 days."
  type        = bool
}

variable "log_retention_days" {
  description = "Days to keep logs."
  type        = number
}

variable "gitlab_url" {
  description = "Address of the self-managed GitLab server."
  type        = string
}

variable "runner_instance_type" {
  description = "Arm64 instance type for the GitLab runner."
  type        = string
  default     = "t4g.medium"
}

variable "state_bucket" {
  description = "Terraform state bucket name."
  type        = string
}

variable "domain" {
  description = "Base domain of the environment, for example dev.example.com."
  type        = string
}

variable "zone_name" {
  description = "Route 53 zone shared by all environments."
  type        = string
}

variable "database" {
  description = "Aurora size."
  type        = object({ instance_class = string, instances = number, max_readers = number, backup_days = number })
}

variable "cache" {
  description = "Valkey size."
  type        = object({ node_type = string, nodes = number })
}

variable "recovery_region" {
  description = "Second region for database copies. Null turns the copies off."
  type        = string
  default     = null
}

variable "runner_pushes_images" {
  description = "Let this environment's runner publish container images. Enable it in one environment."
  type        = bool
  default     = false
}

variable "watch_ses_reputation" {
  description = "Page on account-wide SES bounce and complaint rates. Enable it in one environment."
  type        = bool
  default     = false
}
