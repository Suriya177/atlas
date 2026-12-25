variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "region" {
  description = "AWS region, used in VPC endpoint service names."
  type        = string
}

variable "vpc_cidr" {
  description = "VPC address range. Must be a /16, because the subnet layout depends on it."
  type        = string

  validation {
    condition     = can(cidrhost(var.vpc_cidr, 0)) && endswith(var.vpc_cidr, "/16")
    error_message = "vpc_cidr must be a valid /16 range."
  }
}

variable "availability_zones" {
  description = "The three Availability Zones to use, in a fixed order. Reordering them replaces subnets."
  type        = list(string)

  validation {
    condition     = length(distinct(var.availability_zones)) == 3 && length(var.availability_zones) == 3
    error_message = "Provide exactly three different Availability Zones."
  }
}

variable "nat_gateway_per_az" {
  description = "Create one NAT gateway in each zone. When false, all zones share one."
  type        = bool
}

variable "interface_endpoint_services" {
  description = "AWS services reached through interface VPC endpoints, for example ecr.api. Empty means the traffic uses NAT."
  type        = set(string)
  default     = []
}

variable "cluster_name" {
  description = "EKS cluster name, used in the subnet tag that Karpenter discovers."
  type        = string
}

variable "kms_key_arn" {
  description = "KMS key that encrypts the flow logs."
  type        = string
}

variable "log_retention_days" {
  description = "Days to keep VPC flow logs."
  type        = number
}
