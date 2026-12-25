mock_provider "aws" {
  source = "../../testing/mocks"
}

variables {
  name               = "atlas-prod"
  region             = "ap-south-1"
  vpc_cidr           = "10.20.0.0/16"
  availability_zones = ["ap-south-1a", "ap-south-1b", "ap-south-1c"]
  nat_gateway_per_az = true
  cluster_name       = "atlas-prod"
  kms_key_arn        = "arn:aws:kms:ap-south-1:111122223333:key/00000000-0000-0000-0000-000000000000"
  log_retention_days = 30
}

run "subnet_layout_matches_design" {
  assert {
    condition     = [for az in var.availability_zones : aws_subnet.public[az].cidr_block] == ["10.20.0.0/24", "10.20.1.0/24", "10.20.2.0/24"]
    error_message = "Public subnets differ from docs/system-design.md."
  }

  assert {
    condition     = [for az in var.availability_zones : aws_subnet.data[az].cidr_block] == ["10.20.10.0/24", "10.20.11.0/24", "10.20.12.0/24"]
    error_message = "Data subnets differ from docs/system-design.md."
  }

  assert {
    condition     = [for az in var.availability_zones : aws_subnet.app[az].cidr_block] == ["10.20.32.0/19", "10.20.64.0/19", "10.20.96.0/19"]
    error_message = "App subnets differ from docs/system-design.md."
  }
}

run "one_nat_per_zone" {
  assert {
    condition     = length(aws_nat_gateway.this) == 3
    error_message = "Expected a NAT gateway in each zone."
  }

  assert {
    condition     = alltrue([for az in var.availability_zones : aws_route.app_nat[az].nat_gateway_id == aws_nat_gateway.this[az].id])
    error_message = "Each zone must use its own NAT gateway."
  }
}

run "single_nat_is_shared" {
  variables {
    nat_gateway_per_az = false
  }

  assert {
    condition     = length(aws_nat_gateway.this) == 1
    error_message = "Expected one shared NAT gateway."
  }

  assert {
    condition     = alltrue([for route in aws_route.app_nat : route.nat_gateway_id == aws_nat_gateway.this["ap-south-1a"].id])
    error_message = "All zones must use the shared NAT gateway."
  }
}

run "interface_endpoints" {
  variables {
    interface_endpoint_services = ["sts", "ecr.api"]
  }

  assert {
    condition     = aws_vpc_endpoint.interface["sts"].service_name == "com.amazonaws.ap-south-1.sts"
    error_message = "Wrong endpoint service name."
  }
}

run "rejects_two_zones" {
  command = plan

  variables {
    availability_zones = ["ap-south-1a", "ap-south-1b"]
  }

  expect_failures = [var.availability_zones]
}
