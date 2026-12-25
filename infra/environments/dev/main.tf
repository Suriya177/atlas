locals {
  account_id = "111122223333" # placeholder
  region     = "ap-south-1"
}

module "platform" {
  source = "../../modules/platform"

  environment = "dev"
  account_id  = local.account_id
  region      = local.region

  vpc_cidr           = "10.0.0.0/16"
  availability_zones = ["ap-south-1a", "ap-south-1b", "ap-south-1c"]
  nat_gateway_per_az = false

  cluster_admin_role_arns = ["arn:aws:iam::${local.account_id}:role/atlas-dev-admin"]
  deletion_protection     = false
  log_retention_days      = 7

  system_node_group = {
    instance_types = ["t4g.large"]
    min_size       = 2
    max_size       = 3
  }

  domain    = "dev.example.com"
  zone_name = "example.com"

  database = {
    instance_class = "db.t4g.medium"
    instances      = 1
    max_readers    = 0
    backup_days    = 1
  }

  cache = {
    node_type = "cache.t4g.micro"
    nodes     = 1
  }

  runner_pushes_images = true

  gitlab_url   = "https://gitlab.example.com"
  state_bucket = "atlas-tfstate-${local.account_id}"
}
