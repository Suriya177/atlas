# A GitLab runner inside the VPC. It gets AWS access from its instance role, so
# AWS never has to reach the GitLab server. Engineers also use this host, through
# Session Manager, to reach the private Kubernetes API.

resource "aws_secretsmanager_secret" "token" {
  name        = "atlas/${var.environment}/gitlab-runner-token"
  description = "GitLab runner authentication token. Set the value outside Terraform."
  kms_key_id  = var.kms_key_arn

  # Zero lets dev and staging be destroyed and rebuilt under the same name.
  recovery_window_in_days = var.secret_recovery_days
}

resource "aws_security_group" "this" {
  name        = "${var.name}-gitlab-runner"
  description = "GitLab runner: no inbound access"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-gitlab-runner" }
}

resource "aws_vpc_security_group_egress_rule" "https" {
  security_group_id = aws_security_group.this.id
  description       = "HTTPS to GitLab, AWS and package registries"
  cidr_ipv4         = "0.0.0.0/0"
  from_port         = 443
  to_port           = 443
  ip_protocol       = "tcp"
}

resource "aws_vpc_security_group_ingress_rule" "kubernetes_api" {
  security_group_id            = var.cluster_security_group_id
  description                  = "Kubernetes API from the GitLab runner host"
  referenced_security_group_id = aws_security_group.this.id
  from_port                    = 443
  to_port                      = 443
  ip_protocol                  = "tcp"
}

resource "aws_launch_template" "this" {
  name_prefix            = "${var.name}-gitlab-runner-"
  image_id               = "resolve:ssm:/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-arm64"
  instance_type          = var.instance_type
  vpc_security_group_ids = [aws_security_group.this.id]

  user_data = base64encode(templatefile("${path.module}/user-data.sh.tftpl", {
    region             = var.region
    secret_id          = aws_secretsmanager_secret.token.name
    gitlab_url         = var.gitlab_url
    concurrent_jobs    = var.concurrent_jobs
    allow_image_builds = var.allow_image_builds
  }))

  iam_instance_profile {
    arn = aws_iam_instance_profile.this.arn
  }

  # Jobs run in containers, one network hop further away than the host.
  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 2
  }

  block_device_mappings {
    device_name = "/dev/xvda"

    ebs {
      volume_type           = "gp3"
      volume_size           = 50
      encrypted             = true
      delete_on_termination = true
    }
  }

  tag_specifications {
    resource_type = "instance"
    tags          = { Name = "${var.name}-gitlab-runner" }
  }
}

# A group of one: it replaces the instance if it fails.
resource "aws_autoscaling_group" "this" {
  name                = "${var.name}-gitlab-runner"
  min_size            = 1
  max_size            = 1
  vpc_zone_identifier = var.subnet_ids

  launch_template {
    id      = aws_launch_template.this.id
    version = aws_launch_template.this.latest_version
  }

  instance_refresh {
    strategy = "Rolling"

    preferences {
      min_healthy_percentage = 0
    }
  }

  # The boot script runs once, so its access must exist before the instance does.
  depends_on = [
    aws_iam_role_policy.this,
    aws_iam_role_policy_attachment.ssm,
    aws_vpc_security_group_egress_rule.https,
  ]
}
