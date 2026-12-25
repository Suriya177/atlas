output "topic_arn" {
  description = "Alert topic. Subscribe the on-call tool to it."
  value       = aws_sns_topic.alerts.arn
}
