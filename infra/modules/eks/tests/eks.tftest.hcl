mock_provider "aws" {
  source = "../../testing/mocks"
}

variables {
  name                = "atlas-dev"
  kubernetes_version  = "1.36"
  subnet_ids          = ["subnet-a", "subnet-b", "subnet-c"]
  admin_role_arns     = ["arn:aws:iam::111122223333:role/atlas-platform-admin"]
  kms_key_arn         = "arn:aws:kms:ap-south-1:111122223333:key/00000000-0000-0000-0000-000000000000"
  log_retention_days  = 7
  deletion_protection = false
  system_node_group   = { instance_types = ["t4g.large"], min_size = 2, max_size = 3 }
}

run "secure_defaults" {
  assert {
    condition     = !aws_eks_cluster.this.vpc_config[0].endpoint_public_access && aws_eks_cluster.this.vpc_config[0].endpoint_private_access
    error_message = "The Kubernetes API must be private by default."
  }

  assert {
    condition     = one(aws_eks_cluster.this.encryption_config).provider[0].key_arn == var.kms_key_arn && contains(one(aws_eks_cluster.this.encryption_config).resources, "secrets")
    error_message = "Kubernetes secrets must be encrypted with the environment key."
  }

  assert {
    condition     = toset(aws_eks_node_group.system.subnet_ids) == toset(var.subnet_ids)
    error_message = "Nodes must run in the private application subnets."
  }

  assert {
    condition     = aws_launch_template.system.metadata_options[0].http_tokens == "required" && aws_launch_template.system.metadata_options[0].http_put_response_hop_limit == 1
    error_message = "Nodes must require IMDSv2 with a hop limit of 1."
  }

  assert {
    condition     = jsondecode(aws_eks_addon.vpc_cni.configuration_values).enableNetworkPolicy == "true"
    error_message = "NetworkPolicy enforcement must be on."
  }
}

run "addons_are_limited_to_this_cluster" {
  assert {
    condition     = !contains(keys(aws_iam_role_policy_attachment.node), "AmazonEKS_CNI_Policy")
    error_message = "The node role must not carry the account-wide CNI policy."
  }

  assert {
    condition     = jsondecode(aws_eks_addon.vpc_cni.configuration_values).env.CLUSTER_NAME == var.name && jsondecode(aws_eks_addon.ebs_csi.configuration_values).controller.k8sTagClusterId == var.name
    error_message = "Both add-ons must tag their resources with the cluster name, or their policies will block them."
  }

  assert {
    condition     = endswith(aws_iam_role_policy_attachment.ebs_csi.policy_arn, "/AmazonEBSCSIDriverEKSClusterScopedPolicy")
    error_message = "The storage driver must use the policy limited to one cluster."
  }
}

run "named_ranges_open_public_endpoint" {
  variables {
    public_access_cidrs = ["203.0.113.0/24"]
  }

  assert {
    condition     = aws_eks_cluster.this.vpc_config[0].endpoint_public_access
    error_message = "Named ranges should enable the public endpoint."
  }
}

run "rejects_open_endpoint" {
  command = plan

  variables {
    public_access_cidrs = ["0.0.0.0/1", "128.0.0.0/1"]
  }

  expect_failures = [var.public_access_cidrs]
}
