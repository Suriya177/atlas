variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "kms_key_arn" {
  description = "KMS key that encrypts the topic and queues."
  type        = string
}
