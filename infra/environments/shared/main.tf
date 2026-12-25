# Resources that all environments use. Apply this before dev, staging and prod.

locals {
  account_id = "111122223333" # placeholder
  region     = "ap-south-1"
}

resource "aws_route53_zone" "this" {
  name = "example.com"
}

resource "aws_ecr_repository" "this" {
  for_each = toset(["user-service", "catalog-service", "order-service", "notification-worker", "db-migrate"])

  name                 = "atlas/${each.key}"
  image_tag_mutability = "IMMUTABLE"

  image_scanning_configuration {
    scan_on_push = true
  }

  encryption_configuration {
    encryption_type = "KMS"
  }
}

resource "aws_ecr_lifecycle_policy" "this" {
  for_each = aws_ecr_repository.this

  repository = each.value.name

  policy = jsonencode({
    rules = [{
      rulePriority = 1
      description  = "Keep the last 100 images"
      selection    = { tagStatus = "any", countType = "imageCountMoreThan", countNumber = 100 }
      action       = { type = "expire" }
    }]
  })
}

# A copy of each image in the recovery region.
resource "aws_ecr_replication_configuration" "this" {
  replication_configuration {
    rule {
      destination {
        region      = "ap-south-2"
        registry_id = local.account_id
      }

      repository_filter {
        filter      = "atlas/"
        filter_type = "PREFIX_MATCH"
      }
    }
  }
}
