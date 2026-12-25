variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "domain" {
  description = "Domain that sends email."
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
