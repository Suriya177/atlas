# The published controller policies assume one cluster per account. All environments
# share an account here, so these denies keep each controller inside its own.

locals {
  # Without this, Karpenter could start a node in another environment's VPC.
  karpenter_boundary = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Sid    = "DenyOtherNetworks"
      Effect = "Deny"
      Action = ["ec2:CreateFleet", "ec2:RunInstances"]
      Resource = [
        "arn:aws:ec2:${var.region}:*:security-group/*",
        "arn:aws:ec2:${var.region}:*:subnet/*",
      ]
      Condition = { StringNotEquals = { "aws:ResourceTag/karpenter.sh/discovery" = var.cluster_name } }
    }]
  })

  load_balancer_boundary = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "DenyOtherSecurityGroups"
        Effect = "Deny"
        Action = [
          "ec2:AuthorizeSecurityGroupIngress",
          "ec2:DeleteSecurityGroup",
          "ec2:RevokeSecurityGroupIngress",
        ]
        Resource  = "arn:aws:ec2:${var.region}:*:security-group/*"
        Condition = { ArnNotEquals = { "ec2:Vpc" = "arn:aws:ec2:${var.region}:${var.account_id}:vpc/${var.vpc_id}" } }
      },
      # The controller tags what it creates with its cluster name. The published
      # policy still allows WAF association changes on any load balancer.
      {
        Sid    = "DenyOtherLoadBalancers"
        Effect = "Deny"
        Action = [
          "elasticloadbalancing:Add*",
          "elasticloadbalancing:Delete*",
          "elasticloadbalancing:Deregister*",
          "elasticloadbalancing:Modify*",
          "elasticloadbalancing:Register*",
          "elasticloadbalancing:Remove*",
          "elasticloadbalancing:Set*",
        ]
        Resource = "*"
        Condition = {
          Null            = { "aws:ResourceTag/elbv2.k8s.aws/cluster" = "false" }
          StringNotEquals = { "aws:ResourceTag/elbv2.k8s.aws/cluster" = var.cluster_name }
        }
      },
    ]
  })
}
