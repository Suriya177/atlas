mock_provider "aws" {
  source = "../../testing/mocks"
}

variables {
  name                      = "atlas-dev"
  environment               = "dev"
  region                    = "ap-south-1"
  account_id                = "111122223333"
  vpc_id                    = "vpc-1"
  subnet_ids                = ["subnet-a", "subnet-b", "subnet-c"]
  cluster_security_group_id = "sg-cluster"
  gitlab_url                = "https://gitlab.example.com"
  instance_type             = "t4g.medium"
  kms_key_arn               = "arn:aws:kms:ap-south-1:111122223333:key/00000000-0000-0000-0000-000000000000"
  state_bucket              = "atlas-tfstate-111122223333"
}

run "least_access" {
  assert {
    condition     = endswith(aws_iam_role_policy_attachment.ssm.policy_arn, "/AmazonSSMManagedInstanceCore")
    error_message = "Only the Session Manager policy may be attached."
  }

  assert {
    condition = one([
      for statement in jsondecode(aws_iam_role_policy.this.policy).Statement :
      statement.Resource if statement.Sid == "ReadOwnState"
    ]) == "arn:aws:s3:::atlas-tfstate-111122223333/dev/*"
    error_message = "The runner must read only its own environment's state."
  }

  # Settings reads only: no writes, and no reads of stored data.
  assert {
    condition = alltrue([
      for action in one([
        for statement in jsondecode(aws_iam_role_policy.this.policy).Statement :
        statement.Action if statement.Sid == "ReadSettings"
      ]) :
      can(regex("^[a-z0-9-]+:(Describe|List|Get)", action)) &&
      !can(regex("GetObject|GetSecretValue|GetParameter|ReceiveMessage|AdminGet|ListUsers", action))
    ])
    error_message = "The runner has an account-wide action that is not a settings read."
  }
}

run "reaches_private_api_over_https_only" {
  assert {
    condition     = aws_vpc_security_group_ingress_rule.kubernetes_api.security_group_id == "sg-cluster" && aws_vpc_security_group_ingress_rule.kubernetes_api.from_port == 443
    error_message = "The runner host must reach the Kubernetes API on port 443."
  }
}

run "user_data_renders" {
  assert {
    condition     = strcontains(base64decode(aws_launch_template.this.user_data), "--url \"https://gitlab.example.com\"") && strcontains(base64decode(aws_launch_template.this.user_data), "amazon/2023/$basearch")
    error_message = "The boot script did not render as expected."
  }
}

run "rejects_plain_http" {
  command = plan

  variables {
    gitlab_url = "http://gitlab.example.com"
  }

  expect_failures = [var.gitlab_url]
}
