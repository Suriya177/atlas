mock_provider "aws" {
  source = "../../testing/mocks"
}

# The mock provider cannot supply the DKIM tokens that this module reads.
override_module {
  target = module.platform.module.email
  outputs = {
    identity_arn           = "arn:aws:ses:ap-south-1:111122223333:identity/mock"
    configuration_set_arn  = "arn:aws:ses:ap-south-1:111122223333:configuration-set/mock"
    configuration_set_name = "mock"
  }
}

run "environment_settings" {
  command = plan

  assert {
    condition     = output.platform.network.nat_gateway_count == 3
    error_message = "prod should have 3 NAT gateway(s)."
  }

  assert {
    condition     = output.platform.cluster.cluster_name == "atlas-prod"
    error_message = "Unexpected cluster name."
  }

  assert {
    condition     = !output.platform.cluster.endpoint_public_access
    error_message = "The Kubernetes API must be private."
  }

  assert {
    condition     = output.platform.cluster.deletion_protection == true
    error_message = "Unexpected deletion protection setting."
  }
}
