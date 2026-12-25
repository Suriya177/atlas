variable "name" {
  description = "Cluster name, for example atlas-dev."
  type        = string
}

variable "kubernetes_version" {
  description = "Kubernetes minor version."
  type        = string
}

variable "subnet_ids" {
  description = "Private application subnets for the control plane interfaces and nodes."
  type        = list(string)
}

variable "public_access_cidrs" {
  description = "Ranges that may reach the public Kubernetes API endpoint. Empty keeps the endpoint private."
  type        = list(string)
  default     = []

  validation {
    condition     = alltrue([for cidr in var.public_access_cidrs : try(tonumber(split("/", cidr)[1]) >= 16, false)])
    error_message = "Each range must be /16 or smaller, so the Kubernetes API is never open to the internet."
  }
}

variable "admin_role_arns" {
  description = "IAM roles that receive cluster administrator access."
  type        = set(string)
}

variable "viewer_role_arns" {
  description = "IAM roles that receive read-only access to the cluster, without secrets."
  type        = set(string)
  default     = []
}

variable "kms_key_arn" {
  description = "KMS key that encrypts Kubernetes secrets and control plane logs."
  type        = string
}

variable "log_retention_days" {
  description = "Days to keep control plane logs."
  type        = number
}

variable "deletion_protection" {
  description = "Prevent the cluster from being deleted."
  type        = bool
}

variable "system_node_group" {
  description = "Size of the managed node group that runs cluster components. Karpenter provides application nodes."
  type = object({
    instance_types = list(string)
    min_size       = number
    max_size       = number
  })
}

variable "addon_versions" {
  description = "Pinned add-on versions by add-on name. Unlisted add-ons use the EKS default for the Kubernetes version."
  type        = map(string)
  default     = {}
}
