# An IAM role that one Kubernetes service account receives through EKS Pod Identity.
resource "aws_iam_role" "this" {
  name = "${var.cluster_name}-${var.name}"

  # The condition stops service accounts in other clusters from using the role,
  # which matters because all environments share one AWS account.
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "pods.eks.amazonaws.com" }
      Action    = ["sts:AssumeRole", "sts:TagSession"]
      Condition = {
        StringEquals = {
          "aws:RequestTag/eks-cluster-name"           = var.cluster_name
          "aws:RequestTag/kubernetes-namespace"       = var.namespace
          "aws:RequestTag/kubernetes-service-account" = var.service_account
        }
      }
    }]
  })
}

resource "aws_iam_policy" "this" {
  for_each = var.policies

  name = "${var.cluster_name}-${var.name}-${each.key}"

  # Decoding and encoding removes whitespace and rejects invalid JSON.
  policy = jsonencode(jsondecode(each.value))
}

resource "aws_iam_role_policy_attachment" "this" {
  for_each = var.policies

  role       = aws_iam_role.this.name
  policy_arn = aws_iam_policy.this[each.key].arn
}

resource "aws_eks_pod_identity_association" "this" {
  cluster_name    = var.cluster_name
  namespace       = var.namespace
  service_account = var.service_account
  role_arn        = aws_iam_role.this.arn
}
