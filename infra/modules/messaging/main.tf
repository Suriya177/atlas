resource "aws_sns_topic" "order_events" {
  name              = "${var.name}-order-events"
  kms_master_key_id = var.kms_key_arn
}

resource "aws_sqs_queue" "notifications" {
  name                       = "${var.name}-notifications"
  visibility_timeout_seconds = 60
  receive_wait_time_seconds  = 20
  message_retention_seconds  = 4 * 24 * 60 * 60
  kms_master_key_id          = var.kms_key_arn

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dead_letter["notifications"].arn
    maxReceiveCount     = 5
  })
}

# "notifications" holds events the worker could not process. "subscription"
# holds events that SNS could not deliver to the queue.
resource "aws_sqs_queue" "dead_letter" {
  for_each = toset(["notifications", "subscription"])

  name                      = "${var.name}-${each.key}-dlq"
  message_retention_seconds = 14 * 24 * 60 * 60
  kms_master_key_id         = var.kms_key_arn
}

resource "aws_sqs_queue_redrive_allow_policy" "notifications" {
  queue_url = aws_sqs_queue.dead_letter["notifications"].id

  redrive_allow_policy = jsonencode({
    redrivePermission = "byQueue"
    sourceQueueArns   = [aws_sqs_queue.notifications.arn]
  })
}

resource "aws_sqs_queue_policy" "from_topic" {
  for_each = {
    notifications = aws_sqs_queue.notifications
    subscription  = aws_sqs_queue.dead_letter["subscription"]
  }

  queue_url = each.value.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid       = "AllowOrderEventsTopic"
      Effect    = "Allow"
      Principal = { Service = "sns.amazonaws.com" }
      Action    = "sqs:SendMessage"
      Resource  = each.value.arn
      Condition = { ArnEquals = { "aws:SourceArn" = aws_sns_topic.order_events.arn } }
    }]
  })
}

resource "aws_sns_topic_subscription" "notifications" {
  topic_arn            = aws_sns_topic.order_events.arn
  protocol             = "sqs"
  endpoint             = aws_sqs_queue.notifications.arn
  raw_message_delivery = true

  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dead_letter["subscription"].arn
  })

  depends_on = [aws_sqs_queue_policy.from_topic]
}
