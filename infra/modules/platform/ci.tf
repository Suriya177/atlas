# What pipeline jobs may publish: the frontend for this environment, and images
# from one environment only. Infrastructure changes are not included.
resource "aws_iam_role_policy" "ci_publish" {
  name = "publish"
  role = module.runner.role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListFrontendBucket"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = module.edge.frontend_bucket_arn
      },
      {
        Sid      = "UploadFrontend"
        Effect   = "Allow"
        Action   = ["s3:DeleteObject", "s3:PutObject"]
        Resource = "${module.edge.frontend_bucket_arn}/*"
      },
      {
        Sid      = "RefreshFrontendCache"
        Effect   = "Allow"
        Action   = "cloudfront:CreateInvalidation"
        Resource = module.edge.distribution_arn
      },
    ]
  })
}

resource "aws_iam_role_policy" "ci_push_images" {
  count = var.runner_pushes_images ? 1 : 0

  name = "push-images"
  role = module.runner.role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "RegistryLogin"
        Effect   = "Allow"
        Action   = "ecr:GetAuthorizationToken"
        Resource = "*"
      },
      {
        Sid    = "PushImages"
        Effect = "Allow"
        Action = [
          "ecr:BatchCheckLayerAvailability",
          "ecr:BatchGetImage",
          "ecr:CompleteLayerUpload",
          "ecr:DescribeImages",
          "ecr:GetDownloadUrlForLayer",
          "ecr:InitiateLayerUpload",
          "ecr:PutImage",
          "ecr:UploadLayerPart",
        ]
        Resource = "arn:aws:ecr:${var.region}:${var.account_id}:repository/atlas/*"
      },
    ]
  })
}
