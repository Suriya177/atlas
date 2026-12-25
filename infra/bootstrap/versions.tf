terraform {
  required_version = ">= 1.17.0, < 2.0.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.75"
    }
  }

}

provider "aws" {
  region = local.region

  # Stops Terraform if the credentials belong to any other account.
  allowed_account_ids = [local.account_id]

  default_tags {
    tags = {
      project     = "atlas"
      environment = "shared"
      managed-by  = "terraform"
    }
  }
}
