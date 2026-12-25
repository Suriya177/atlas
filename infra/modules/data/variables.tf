variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "vpc_id" {
  description = "VPC ID."
  type        = string
}

variable "subnet_ids" {
  description = "Private data subnets, one per zone."
  type        = list(string)
}

variable "client_security_group_id" {
  description = "Security group of the EKS nodes and pods."
  type        = string
}

variable "kms_key_arn" {
  description = "KMS key for data at rest."
  type        = string
}

variable "database" {
  description = "Aurora size. Instances counts the writer and fixed readers; max_readers above that enables auto scaling."
  type        = object({ instance_class = string, instances = number, max_readers = number, backup_days = number })
}

variable "cache" {
  description = "Valkey size. Two or more nodes enable failover."
  type        = object({ node_type = string, nodes = number })
}

variable "deletion_protection" {
  description = "Protect the database, and keep a final snapshot."
  type        = bool
}
