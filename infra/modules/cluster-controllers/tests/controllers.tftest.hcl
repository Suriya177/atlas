mock_provider "aws" {
  source = "../../testing/mocks"
}

variables {
  cluster_name       = "atlas-dev"
  environment        = "dev"
  region             = "ap-south-1"
  account_id         = "111122223333"
  node_role_arn      = "arn:aws:iam::111122223333:role/atlas-dev-node"
  kms_key_arn        = "arn:aws:kms:ap-south-1:111122223333:key/00000000-0000-0000-0000-000000000000"
  log_retention_days = 7
  vpc_id             = "vpc-dev"
}

run "karpenter_policies_render" {
  assert {
    condition     = length(local.karpenter_policies) == 6 && alltrue([for policy in local.karpenter_policies : can(jsondecode(policy))])
    error_message = "Every Karpenter policy must be valid JSON."
  }

  assert {
    condition     = jsondecode(local.karpenter_policies["iam-integration"]).Statement[0].Resource == var.node_role_arn
    error_message = "Karpenter may pass only this cluster's node role."
  }

  assert {
    condition     = jsondecode(local.karpenter_policies["interruption"]).Statement[0].Resource == aws_sqs_queue.interruption.arn
    error_message = "Karpenter must read its own queue."
  }

  # IAM rejects managed policies over 6,144 characters.
  assert {
    condition     = alltrue([for policy in local.karpenter_policies : length(jsonencode(jsondecode(policy))) <= 6144])
    error_message = "A Karpenter policy is too long for IAM."
  }

  assert {
    condition     = length(jsonencode(jsondecode(local.load_balancer_policy))) <= 6144
    error_message = "The load balancer controller policy is too long for IAM."
  }
}

run "controllers_stay_in_their_own_environment" {
  assert {
    condition     = jsondecode(local.karpenter_boundary).Statement[0].Condition.StringNotEquals["aws:ResourceTag/karpenter.sh/discovery"] == "atlas-dev"
    error_message = "Karpenter must be denied other clusters' subnets and security groups."
  }

  assert {
    condition     = jsondecode(local.load_balancer_boundary).Statement[0].Condition.ArnNotEquals["ec2:Vpc"] == "arn:aws:ec2:ap-south-1:111122223333:vpc/vpc-dev"
    error_message = "The load balancer controller must be denied security groups in other VPCs."
  }

  assert {
    condition     = jsondecode(local.load_balancer_boundary).Statement[1].Condition.StringNotEquals["aws:ResourceTag/elbv2.k8s.aws/cluster"] == "atlas-dev"
    error_message = "The load balancer controller must be denied other clusters' load balancers."
  }
}

run "all_interruption_events_reach_the_queue" {
  assert {
    condition     = length(aws_cloudwatch_event_target.interruption) == 5 && alltrue([for target in aws_cloudwatch_event_target.interruption : target.arn == aws_sqs_queue.interruption.arn])
    error_message = "All five event types must go to the Karpenter queue."
  }
}
