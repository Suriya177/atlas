# These alarms keep working when the cluster, and so Prometheus, is down. The load
# balancer has no alarm here, because Kubernetes creates it after Terraform runs.

resource "aws_sns_topic" "alerts" {
  name              = "${var.name}-alerts"
  kms_master_key_id = var.kms_key_arn
}

locals {
  alarms = merge(
    {
      for key, queue in var.dead_letter_queue_names : "dlq-${key}" => {
        description = "A dead-letter queue holds messages that need attention."
        namespace   = "AWS/SQS"
        metric      = "ApproximateNumberOfMessagesVisible"
        dimensions  = { QueueName = queue }
        threshold   = 0
        periods     = 5
      }
    },
    {
      queue-delayed = {
        description = "The oldest notification has waited more than 10 minutes."
        namespace   = "AWS/SQS"
        metric      = "ApproximateAgeOfOldestMessage"
        dimensions  = { QueueName = var.queue_name }
        threshold   = 600
        periods     = 5
      }
      database-cpu = {
        description = "The database writer has been above 80% CPU for 15 minutes."
        namespace   = "AWS/RDS"
        metric      = "CPUUtilization"
        dimensions  = { DBClusterIdentifier = var.database_cluster_identifier, Role = "WRITER" }
        threshold   = 80
        periods     = 15
      }
    },
  )
}

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each = local.alarms

  alarm_name          = "${var.name}-${each.key}"
  alarm_description   = each.value.description
  namespace           = each.value.namespace
  metric_name         = each.value.metric
  dimensions          = each.value.dimensions
  statistic           = "Maximum"
  comparison_operator = "GreaterThanThreshold"
  threshold           = each.value.threshold
  period              = 60
  evaluation_periods  = each.value.periods
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}

resource "aws_cloudwatch_metric_alarm" "connections_pinned" {
  alarm_name          = "${var.name}-connections-pinned"
  alarm_description   = "TICKET: more than 20% of RDS Proxy database connections are pinned."
  comparison_operator = "GreaterThanThreshold"
  threshold           = 20
  evaluation_periods  = 15
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]

  metric_query {
    id          = "percent"
    expression  = "100 * pinned / total"
    label       = "Pinned connections (%)"
    return_data = true
  }

  dynamic "metric_query" {
    for_each = {
      pinned = "DatabaseConnectionsCurrentlySessionPinned"
      total  = "DatabaseConnections"
    }

    content {
      id = metric_query.key

      metric {
        namespace   = "AWS/RDS"
        metric_name = metric_query.value
        dimensions  = { ProxyName = var.database_proxy_name }
        period      = 60
        stat        = "Maximum"
      }
    }
  }
}

# The only paging alarm here. SES reviews or suspends accounts above these rates.
resource "aws_cloudwatch_metric_alarm" "ses_reputation" {
  for_each = var.watch_ses_reputation ? {
    bounce    = { metric = "Reputation.BounceRate", threshold = 0.04 }
    complaint = { metric = "Reputation.ComplaintRate", threshold = 0.0008 }
  } : {}

  alarm_name          = "${var.name}-ses-${each.key}-rate"
  alarm_description   = "PAGE: SES ${each.key} rate is too high. https://gitlab.example.com/platform/atlas/-/blob/main/docs/runbooks/ses-reputation.md"
  namespace           = "AWS/SES"
  metric_name         = each.value.metric
  statistic           = "Maximum"
  comparison_operator = "GreaterThanThreshold"
  threshold           = each.value.threshold
  period              = 3600
  evaluation_periods  = 1
  treat_missing_data  = "ignore"
  alarm_actions       = [aws_sns_topic.alerts.arn]
  ok_actions          = [aws_sns_topic.alerts.arn]
}
