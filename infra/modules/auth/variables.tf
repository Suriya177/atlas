variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "domain" {
  description = "Base domain of the environment. Sign-in uses auth.<domain>."
  type        = string
}

variable "zone_id" {
  description = "Route 53 zone that holds the domain."
  type        = string
}

variable "certificate_arn" {
  description = "Certificate in us-east-1 that covers auth.<domain>."
  type        = string
}

variable "email_identity_arn" {
  description = "SES identity that sends verification emails."
  type        = string
}

variable "deletion_protection" {
  description = "Protect the user pool from deletion."
  type        = bool
}
