# One IAM role per workload, holding only what that workload uses.

locals {
  use_key_for = {
    for service in ["sns", "sqs"] : service => {
      Effect    = "Allow"
      Action    = ["kms:Decrypt", "kms:GenerateDataKey"]
      Resource  = var.kms_key_arn
      Condition = { StringEquals = { "kms:ViaService" = "${service}.${var.region}.amazonaws.com" } }
    }
  }

  database_login = {
    for user in ["users", "catalog", "orders", "notifications"] : user => {
      Effect   = "Allow"
      Action   = "rds-db:connect"
      Resource = "${var.proxy_dbuser_arn}/atlas_${user}"
    }
  }

  workloads = {
    user-service = {
      namespace = "atlas"
      statements = [
        local.database_login["users"],
        {
          Effect   = "Allow"
          Action   = ["cognito-idp:AdminDeleteUser", "cognito-idp:AdminGetUser"]
          Resource = var.user_pool_arn
        },
      ]
    }

    catalog-service = {
      namespace = "atlas"
      statements = [
        local.database_login["catalog"],
        { Effect = "Allow", Action = "elasticache:Connect", Resource = var.valkey_connect_arns },
      ]
    }

    order-service = {
      namespace  = "atlas"
      statements = [local.database_login["orders"]]
    }

    outbox-relay = {
      namespace = "atlas"
      statements = [
        local.database_login["orders"],
        { Effect = "Allow", Action = "sns:Publish", Resource = var.topic_arn },
        local.use_key_for["sns"],
      ]
    }

    notification-worker = {
      namespace = "atlas"
      statements = [
        local.database_login["notifications"],
        {
          Effect = "Allow"
          Action = [
            "sqs:ChangeMessageVisibility",
            "sqs:DeleteMessage",
            "sqs:GetQueueAttributes",
            "sqs:ReceiveMessage",
          ]
          Resource = var.queue_arn
        },
        local.use_key_for["sqs"],
        {
          Effect    = "Allow"
          Action    = "ses:SendEmail"
          Resource  = var.email_arns
          Condition = { StringEquals = { "ses:FromAddress" = var.email_from } }
        },
        # A phone number is not an AWS resource, so topics are excluded instead.
        { Effect = "Allow", Action = "sns:Publish", NotResource = "arn:aws:sns:*:*:*" },
      ]
    }

    db-migrate = {
      namespace = "atlas"
      statements = [{
        Effect   = "Allow"
        Action   = "rds-db:connect"
        Resource = "${var.cluster_dbuser_arn}/atlas_migrator"
      }]
    }

    keda-operator = {
      namespace = "keda"
      statements = [{
        Effect   = "Allow"
        Action   = "sqs:GetQueueAttributes"
        Resource = var.queue_arn
      }]
    }

    # All environments share one DNS zone, so limit each to its own API records.
    external-dns = {
      namespace = "external-dns"
      statements = [
        {
          Effect   = "Allow"
          Action   = "route53:ChangeResourceRecordSets"
          Resource = var.zone_arn
          Condition = {
            "ForAllValues:StringLike" = {
              "route53:ChangeResourceRecordSetsNormalizedRecordNames" = [var.api_host, "*-${var.api_host}"]
            }
          }
        },
        {
          Effect   = "Allow"
          Action   = ["route53:ListHostedZones", "route53:ListResourceRecordSets", "route53:ListTagsForResources"]
          Resource = "*"
        },
      ]
    }
  }
}

module "role" {
  source   = "../pod-role"
  for_each = local.workloads

  cluster_name    = var.cluster_name
  name            = each.key
  namespace       = each.value.namespace
  service_account = each.key
  policies        = { main = jsonencode({ Version = "2012-10-17", Statement = each.value.statements }) }
}
