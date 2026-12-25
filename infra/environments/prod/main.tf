locals {
  account_id = "111122223333" # placeholder
  region     = "ap-south-1"
}

module "platform" {
  source = "../../modules/platform"

  environment = "prod"
  account_id  = local.account_id
  region      = local.region

  vpc_cidr           = "10.20.0.0/16"
  availability_zones = ["ap-south-1a", "ap-south-1b", "ap-south-1c"]
  nat_gateway_per_az = true

  interface_endpoint_services = [
    "ecr.api",
    "ecr.dkr",
    "logs",
    "secretsmanager",
    "sns",
    "sqs",
    "sts",
  ]

  cluster_admin_role_arns  = ["arn:aws:iam::${local.account_id}:role/atlas-prod-admin"]
  cluster_viewer_role_arns = ["arn:aws:iam::${local.account_id}:role/atlas-prod-viewer"]
  deletion_protection      = true
  log_retention_days       = 30

  system_node_group = {
    instance_types = ["m7g.xlarge"]
    min_size       = 3
    max_size       = 6
  }

  domain    = "example.com"
  zone_name = "example.com"

  database = {
    instance_class = "db.r7g.xlarge"
    instances      = 2
    max_readers    = 3
    backup_days    = 35
  }

  cache = {
    node_type = "cache.r7g.large"
    nodes     = 2
  }

  recovery_region      = "ap-south-2"
  watch_ses_reputation = true

  gitlab_url   = "https://gitlab.example.com"
  state_bucket = "atlas-tfstate-${local.account_id}"
}
