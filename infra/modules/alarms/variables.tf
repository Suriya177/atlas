variable "name" {
  description = "Prefix for resource names, for example atlas-dev."
  type        = string
}

variable "kms_key_arn" {
  description = "KMS key that encrypts the alert topic."
  type        = string
}

variable "dead_letter_queue_names" {
  description = "Dead-letter queues to watch."
  type        = map(string)
}

variable "queue_name" {
  description = "Notifications queue to watch."
  type        = string
}

variable "database_cluster_identifier" {
  description = "Aurora cluster to watch."
  type        = string
}

variable "database_proxy_name" {
  description = "RDS Proxy to watch."
  type        = string
}

variable "watch_ses_reputation" {
  description = "Alarm on SES bounce and complaint rates. They cover the whole account, so enable it in one environment."
  type        = bool
  default     = false
}
