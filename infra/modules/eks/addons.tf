# Each add-on that calls AWS gets its own role, limited to this cluster, because
# all environments share one account.
locals {
  addon_service_accounts = {
    vpc-cni = "aws-node"
    ebs-csi = "ebs-csi-controller-sa"
  }
}

resource "aws_iam_role" "addon" {
  for_each = local.addon_service_accounts

  name = "${var.name}-${each.key}"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "pods.eks.amazonaws.com" }
      Action    = ["sts:AssumeRole", "sts:TagSession"]
      Condition = {
        StringEquals = {
          "aws:RequestTag/eks-cluster-name"           = var.name
          "aws:RequestTag/kubernetes-namespace"       = "kube-system"
          "aws:RequestTag/kubernetes-service-account" = each.value
        }
      }
    }]
  })
}

# The VPC CNI project's policy for one cluster. It relies on CLUSTER_NAME, set on
# the add-on below, which makes the CNI tag its network interfaces.
resource "aws_iam_role_policy" "vpc_cni" {
  name = "manage-own-network-interfaces"
  role = aws_iam_role.addon["vpc-cni"].id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "Describe"
        Effect = "Allow"
        Action = [
          "ec2:DescribeInstanceTypes",
          "ec2:DescribeInstances",
          "ec2:DescribeNetworkInterfaces",
          "ec2:DescribeSecurityGroups",
          "ec2:DescribeSubnets",
          "ec2:DescribeTags",
        ]
        Resource = "*"
      },
      {
        Sid       = "CreateTaggedInterfaces"
        Effect    = "Allow"
        Action    = "ec2:CreateNetworkInterface"
        Resource  = "arn:aws:ec2:*:*:network-interface/*"
        Condition = { StringEquals = { "aws:RequestTag/cluster.k8s.amazonaws.com/name" = var.name } }
      },
      {
        Sid       = "CreateInOwnVpc"
        Effect    = "Allow"
        Action    = "ec2:CreateNetworkInterface"
        Resource  = ["arn:aws:ec2:*:*:security-group/*", "arn:aws:ec2:*:*:subnet/*"]
        Condition = { ArnLike = { "ec2:Vpc" = "arn:aws:ec2:*:*:vpc/${aws_eks_cluster.this.vpc_config[0].vpc_id}" } }
      },
      {
        Sid    = "ManageOwnInterfaces"
        Effect = "Allow"
        Action = [
          "ec2:AssignPrivateIpAddresses",
          "ec2:AttachNetworkInterface",
          "ec2:DeleteNetworkInterface",
          "ec2:DetachNetworkInterface",
          "ec2:ModifyNetworkInterfaceAttribute",
          "ec2:UnassignPrivateIpAddresses",
        ]
        Resource  = "arn:aws:ec2:*:*:network-interface/*"
        Condition = { StringEquals = { "aws:ResourceTag/cluster.k8s.amazonaws.com/name" = var.name } }
      },
      {
        Sid    = "AttachToOwnInstances"
        Effect = "Allow"
        Action = [
          "ec2:AttachNetworkInterface",
          "ec2:DetachNetworkInterface",
          "ec2:ModifyNetworkInterfaceAttribute",
        ]
        Resource  = "arn:aws:ec2:*:*:instance/*"
        Condition = { StringEquals = { "aws:ResourceTag/kubernetes.io/cluster/${var.name}" = "owned" } }
      },
      {
        Sid      = "UseSecurityGroups"
        Effect   = "Allow"
        Action   = "ec2:ModifyNetworkInterfaceAttribute"
        Resource = "arn:aws:ec2:*:*:security-group/*"
      },
      {
        Sid      = "TagInterfaces"
        Effect   = "Allow"
        Action   = "ec2:CreateTags"
        Resource = "arn:aws:ec2:*:*:network-interface/*"
      },
      # Without this, a node could claim another cluster's interface by retagging it.
      {
        Sid      = "DenyRetaggingOtherClusters"
        Effect   = "Deny"
        Action   = "ec2:CreateTags"
        Resource = "arn:aws:ec2:*:*:network-interface/*"
        Condition = {
          Null            = { "aws:ResourceTag/cluster.k8s.amazonaws.com/name" = "false" }
          StringNotEquals = { "aws:ResourceTag/cluster.k8s.amazonaws.com/name" = var.name }
        }
      },
    ]
  })
}

# Limits the driver to volumes and snapshots tagged with this cluster's name.
resource "aws_iam_role_policy_attachment" "ebs_csi" {
  role       = aws_iam_role.addon["ebs-csi"].name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEBSCSIDriverEKSClusterScopedPolicy"
}

resource "aws_eks_addon" "before_nodes" {
  for_each = toset(["eks-pod-identity-agent", "kube-proxy"])

  cluster_name                = aws_eks_cluster.this.name
  addon_name                  = each.key
  addon_version               = lookup(var.addon_versions, each.key, null)
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"
}

resource "aws_eks_addon" "vpc_cni" {
  cluster_name                = aws_eks_cluster.this.name
  addon_name                  = "vpc-cni"
  addon_version               = lookup(var.addon_versions, "vpc-cni", null)
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  configuration_values = jsonencode({
    # Without this setting the VPC CNI ignores NetworkPolicy resources.
    enableNetworkPolicy = "true"
    env                 = { CLUSTER_NAME = var.name }
  })

  pod_identity_association {
    role_arn        = aws_iam_role.addon["vpc-cni"].arn
    service_account = local.addon_service_accounts["vpc-cni"]
  }

  depends_on = [
    aws_eks_addon.before_nodes,
    aws_iam_role_policy.vpc_cni,
  ]
}

resource "aws_eks_addon" "coredns" {
  cluster_name                = aws_eks_cluster.this.name
  addon_name                  = "coredns"
  addon_version               = lookup(var.addon_versions, "coredns", null)
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  depends_on = [aws_eks_node_group.system]
}

# Prometheus stores its data on EBS volumes.
resource "aws_eks_addon" "ebs_csi" {
  cluster_name                = aws_eks_cluster.this.name
  addon_name                  = "aws-ebs-csi-driver"
  addon_version               = lookup(var.addon_versions, "aws-ebs-csi-driver", null)
  resolve_conflicts_on_create = "OVERWRITE"
  resolve_conflicts_on_update = "OVERWRITE"

  # Tags new volumes with the cluster name, which the policy above checks.
  configuration_values = jsonencode({
    controller = { k8sTagClusterId = var.name }
  })

  pod_identity_association {
    role_arn        = aws_iam_role.addon["ebs-csi"].arn
    service_account = local.addon_service_accounts["ebs-csi"]
  }

  depends_on = [
    aws_eks_node_group.system,
    aws_iam_role_policy_attachment.ebs_csi,
  ]
}
