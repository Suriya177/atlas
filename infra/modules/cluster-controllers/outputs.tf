output "interruption_queue_name" {
  description = "Queue name for the Karpenter Helm value settings.interruptionQueue."
  value       = aws_sqs_queue.interruption.name
}

output "app_log_group_name" {
  description = "Log group that Fluent Bit writes to."
  value       = aws_cloudwatch_log_group.apps.name
}
