# Data stores, messaging, sign-in and the public edge.

data "aws_route53_zone" "this" {
  name = var.zone_name
}

module "data" {
  source = "../data"

  name                     = local.name
  vpc_id                   = module.network.vpc_id
  subnet_ids               = module.network.data_subnet_ids
  client_security_group_id = module.eks.cluster_security_group_id
  kms_key_arn              = aws_kms_key.this.arn
  database                 = var.database
  cache                    = var.cache
  deletion_protection      = var.deletion_protection
}

module "messaging" {
  source = "../messaging"

  name        = local.name
  kms_key_arn = aws_kms_key.this.arn
}

module "email" {
  source = "../email"

  name    = local.name
  domain  = var.domain
  zone_id = data.aws_route53_zone.this.zone_id
  region  = var.region
}

module "edge" {
  source = "../edge"

  name       = local.name
  account_id = var.account_id
  domain     = var.domain
  zone_id    = data.aws_route53_zone.this.zone_id
  region     = var.region
}

module "auth" {
  source = "../auth"

  name                = local.name
  domain              = var.domain
  zone_id             = data.aws_route53_zone.this.zone_id
  certificate_arn     = module.edge.global_certificate_arn
  email_identity_arn  = module.email.identity_arn
  deletion_protection = var.deletion_protection

  # Cognito checks that the parent domain resolves.
  depends_on = [module.edge]
}

module "service_roles" {
  source = "../service-roles"

  cluster_name        = module.eks.cluster_name
  region              = var.region
  kms_key_arn         = aws_kms_key.this.arn
  proxy_dbuser_arn    = module.data.proxy_dbuser_arn
  cluster_dbuser_arn  = module.data.cluster_dbuser_arn
  valkey_connect_arns = module.data.valkey_connect_arns
  topic_arn           = module.messaging.topic_arn
  queue_arn           = module.messaging.queue_arn
  user_pool_arn       = module.auth.user_pool_arn
  email_arns          = [module.email.identity_arn, module.email.configuration_set_arn]
  email_from          = "no-reply@${var.domain}"
  zone_arn            = data.aws_route53_zone.this.arn
  api_host            = "api.${var.domain}"
}

module "alarms" {
  source = "../alarms"

  name                        = local.name
  kms_key_arn                 = aws_kms_key.this.arn
  dead_letter_queue_names     = module.messaging.dead_letter_queue_names
  queue_name                  = module.messaging.queue_name
  database_cluster_identifier = module.data.database_cluster_identifier
  database_proxy_name         = module.data.database_proxy_name
  watch_ses_reputation        = var.watch_ses_reputation
}

# Lets Alertmanager send cluster alerts to the same topic as the alarms.
module "alertmanager_role" {
  source = "../pod-role"

  cluster_name    = module.eks.cluster_name
  name            = "alertmanager"
  namespace       = "monitoring"
  service_account = "alertmanager"

  policies = {
    publish-alerts = jsonencode({
      Version = "2012-10-17"
      Statement = [
        {
          Effect   = "Allow"
          Action   = "sns:Publish"
          Resource = module.alarms.topic_arn
        },
        {
          Effect    = "Allow"
          Action    = ["kms:Decrypt", "kms:GenerateDataKey*"]
          Resource  = aws_kms_key.this.arn
          Condition = { StringEquals = { "kms:ViaService" = "sns.${var.region}.amazonaws.com" } }
        },
      ]
    })
  }
}

module "backup" {
  source = "../backup"
  count  = var.recovery_region == null ? 0 : 1

  name                 = local.name
  recovery_region      = var.recovery_region
  database_cluster_arn = module.data.database_cluster_arn
}
