output "topic_arn" {
  description = "Order events topic."
  value       = aws_sns_topic.order_events.arn
}

output "queue_arn" {
  description = "Notifications queue ARN."
  value       = aws_sqs_queue.notifications.arn
}

output "queue_url" {
  description = "Notifications queue URL."
  value       = aws_sqs_queue.notifications.url
}

output "queue_name" {
  description = "Notifications queue name."
  value       = aws_sqs_queue.notifications.name
}

output "dead_letter_queue_names" {
  description = "Dead-letter queue names."
  value       = { for key, queue in aws_sqs_queue.dead_letter : key => queue.name }
}
