terraform {
  required_version = ">= 1.17.0, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

  # Backend blocks cannot use variables. The account ID is a placeholder.
  backend "s3" {
    bucket       = "atlas-tfstate-111122223333"
    key          = "staging/platform.tfstate"
    region       = "ap-south-1"
    encrypt      = true
    kms_key_id   = "alias/atlas-tfstate"
    use_lockfile = true
  }
}

provider "aws" {
  region = local.region

  # Stops Terraform if the credentials belong to any other account.
  allowed_account_ids = [local.account_id]

  default_tags {
    tags = {
      project     = "atlas"
      environment = "staging"
      managed-by  = "terraform"
    }
  }
}
