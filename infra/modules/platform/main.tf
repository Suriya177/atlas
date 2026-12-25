# One complete environment: encryption key, network, cluster, controller
# permissions and CI runner.

locals {
  name = "atlas-${var.environment}"
}

resource "aws_kms_key" "this" {
  description             = "${local.name}: Kubernetes secrets, logs and Secrets Manager"
  enable_key_rotation     = true
  deletion_window_in_days = 30

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid       = "AccountAccessThroughIam"
        Effect    = "Allow"
        Principal = { AWS = "arn:aws:iam::${var.account_id}:root" }
        Action    = "kms:*"
        Resource  = "*"
      },
      {
        Sid       = "CloudWatchLogs"
        Effect    = "Allow"
        Principal = { Service = "logs.${var.region}.amazonaws.com" }
        Action    = ["kms:Decrypt", "kms:DescribeKey", "kms:Encrypt", "kms:GenerateDataKey*", "kms:ReEncrypt*"]
        Resource  = "*"
        Condition = {
          ArnLike = {
            "kms:EncryptionContext:aws:logs:arn" = [
              "arn:aws:logs:${var.region}:${var.account_id}:log-group:/atlas/${var.environment}/*",
              "arn:aws:logs:${var.region}:${var.account_id}:log-group:/aws/eks/${local.name}/*",
            ]
          }
        }
      },
      # SNS writes to encrypted queues, and CloudWatch alarms to the alert topic.
      {
        Sid       = "MessageDelivery"
        Effect    = "Allow"
        Principal = { Service = ["cloudwatch.amazonaws.com", "sns.amazonaws.com"] }
        Action    = ["kms:Decrypt", "kms:GenerateDataKey*"]
        Resource  = "*"
        Condition = { StringEquals = { "aws:SourceAccount" = var.account_id } }
      },
    ]
  })
}

resource "aws_kms_alias" "this" {
  name          = "alias/${local.name}"
  target_key_id = aws_kms_key.this.key_id
}

module "network" {
  source = "../network"

  name                        = local.name
  region                      = var.region
  vpc_cidr                    = var.vpc_cidr
  availability_zones          = var.availability_zones
  nat_gateway_per_az          = var.nat_gateway_per_az
  interface_endpoint_services = var.interface_endpoint_services
  cluster_name                = local.name
  kms_key_arn                 = aws_kms_key.this.arn
  log_retention_days          = var.log_retention_days
}

module "eks" {
  source = "../eks"

  name                = local.name
  kubernetes_version  = var.kubernetes_version
  subnet_ids          = module.network.app_subnet_ids
  public_access_cidrs = var.kubernetes_api_public_cidrs
  admin_role_arns     = var.cluster_admin_role_arns
  viewer_role_arns    = var.cluster_viewer_role_arns
  kms_key_arn         = aws_kms_key.this.arn
  log_retention_days  = var.log_retention_days
  deletion_protection = var.deletion_protection
  system_node_group   = var.system_node_group
}

module "controllers" {
  source = "../cluster-controllers"

  cluster_name       = module.eks.cluster_name
  environment        = var.environment
  region             = var.region
  account_id         = var.account_id
  node_role_arn      = module.eks.node_role_arn
  vpc_id             = module.network.vpc_id
  kms_key_arn        = aws_kms_key.this.arn
  log_retention_days = var.log_retention_days
}

module "runner" {
  source = "../gitlab-runner"

  name                      = local.name
  environment               = var.environment
  region                    = var.region
  account_id                = var.account_id
  vpc_id                    = module.network.vpc_id
  subnet_ids                = module.network.app_subnet_ids
  cluster_security_group_id = module.eks.cluster_security_group_id
  gitlab_url                = var.gitlab_url
  instance_type             = var.runner_instance_type
  kms_key_arn               = aws_kms_key.this.arn
  state_bucket              = var.state_bucket
  secret_recovery_days      = var.deletion_protection ? 30 : 0
  allow_image_builds        = var.runner_pushes_images
}
