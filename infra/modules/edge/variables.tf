variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "account_id" {
  description = "AWS account ID, used in the bucket name."
  type        = string
}

variable "domain" {
  description = "Base domain of the environment."
  type        = string
}

variable "zone_id" {
  description = "Route 53 zone that holds the domain."
  type        = string
}

variable "region" {
  description = "AWS region."
  type        = string
}
