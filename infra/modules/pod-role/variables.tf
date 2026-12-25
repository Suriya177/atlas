variable "cluster_name" {
  description = "EKS cluster name. It also prefixes the role name."
  type        = string
}

variable "name" {
  description = "Workload name, for example karpenter."
  type        = string
}

variable "namespace" {
  description = "Kubernetes namespace of the service account."
  type        = string
}

variable "service_account" {
  description = "Kubernetes service account that receives the role."
  type        = string
}

variable "policies" {
  description = "IAM policy documents as JSON, keyed by a short name."
  type        = map(string)
}
