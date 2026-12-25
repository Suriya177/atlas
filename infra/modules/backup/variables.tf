variable "name" {
  description = "Prefix for resource names, for example atlas-prod."
  type        = string
}

variable "recovery_region" {
  description = "Region that receives the backup copy."
  type        = string
}

variable "database_cluster_arn" {
  description = "Aurora cluster to back up."
  type        = string
}
