# AWS permissions for controllers that Argo CD installs in Phase 4.
# Service account names must match the Helm values used there.

locals {
  secret_arn_prefix = "arn:aws:secretsmanager:${var.region}:${var.account_id}:secret:atlas/${var.environment}"

  load_balancer_policy = file("${path.module}/policies/aws-load-balancer-controller.json")

  karpenter_policies = {
    for name in [
      "node-lifecycle",
      "iam-integration",
      "eks-integration",
      "interruption",
      "zonal-shift",
      "resource-discovery",
    ] :
    name => templatefile("${path.module}/policies/karpenter-${name}.json.tftpl", {
      region        = var.region
      account_id    = var.account_id
      cluster_name  = var.cluster_name
      node_role_arn = var.node_role_arn
      queue_arn     = aws_sqs_queue.interruption.arn
    })
  }
}

module "karpenter" {
  source = "../pod-role"

  cluster_name    = var.cluster_name
  name            = "karpenter"
  namespace       = "kube-system"
  service_account = "karpenter"
  policies        = merge(local.karpenter_policies, { own-cluster-only = local.karpenter_boundary })
}

module "load_balancer_controller" {
  source = "../pod-role"

  cluster_name    = var.cluster_name
  name            = "aws-load-balancer-controller"
  namespace       = "kube-system"
  service_account = "aws-load-balancer-controller"
  policies        = { main = local.load_balancer_policy, own-cluster-only = local.load_balancer_boundary }
}

module "external_secrets" {
  source = "../pod-role"

  cluster_name    = var.cluster_name
  name            = "external-secrets"
  namespace       = "external-secrets"
  service_account = "external-secrets"

  policies = {
    read-app-secrets = jsonencode({
      Version = "2012-10-17"
      Statement = [
        {
          Effect   = "Allow"
          Action   = ["secretsmanager:DescribeSecret", "secretsmanager:GetSecretValue"]
          Resource = "${local.secret_arn_prefix}/apps/*"
        },
        {
          Effect    = "Allow"
          Action    = "kms:Decrypt"
          Resource  = var.kms_key_arn
          Condition = { StringEquals = { "kms:ViaService" = "secretsmanager.${var.region}.amazonaws.com" } }
        },
      ]
    })
  }
}

# Terraform creates the log group, so Fluent Bit cannot create unencrypted ones.
resource "aws_cloudwatch_log_group" "apps" {
  name              = "/atlas/${var.environment}/apps"
  retention_in_days = var.log_retention_days
  kms_key_id        = var.kms_key_arn
}

module "fluent_bit" {
  source = "../pod-role"

  cluster_name    = var.cluster_name
  name            = "fluent-bit"
  namespace       = "logging"
  service_account = "fluent-bit"

  policies = {
    write-app-logs = jsonencode({
      Version = "2012-10-17"
      Statement = [{
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:DescribeLogStreams", "logs:PutLogEvents"]
        Resource = "${aws_cloudwatch_log_group.apps.arn}:*"
      }]
    })
  }
}

module "grafana" {
  source = "../pod-role"

  cluster_name    = var.cluster_name
  name            = "grafana"
  namespace       = "monitoring"
  service_account = "grafana"

  policies = {
    read-metrics = jsonencode({
      Version = "2012-10-17"
      Statement = [{
        Effect = "Allow"
        Action = [
          "cloudwatch:DescribeAlarms",
          "cloudwatch:GetMetricData",
          "cloudwatch:ListMetrics",
        ]
        # CloudWatch does not support resource-level limits for these actions.
        Resource = "*"
      }]
    })
  }
}
