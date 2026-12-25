resource "aws_iam_role" "this" {
  name = "${var.name}-gitlab-runner"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

resource "aws_iam_instance_profile" "this" {
  name = "${var.name}-gitlab-runner"
  role = aws_iam_role.this.name
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.this.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

# Jobs can read the settings that "terraform plan -lock=false" compares, but not
# stored data, and they cannot change anything. AWS's ReadOnlyAccess policy is
# too broad here: it would expose prod's data to dev jobs in the shared account.
# Add the read actions for new resource types as later phases create them.
resource "aws_iam_role_policy" "this" {
  name = "runner"
  role = aws_iam_role.this.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid    = "ReadSettings"
        Effect = "Allow"
        Action = [
          "acm:DescribeCertificate",
          "acm:ListTagsForCertificate",
          "application-autoscaling:Describe*",
          "application-autoscaling:ListTagsForResource",
          "autoscaling:Describe*",
          "backup:DescribeBackupVault",
          "backup:GetBackupPlan",
          "backup:GetBackupSelection",
          "backup:ListTags",
          "cloudfront:DescribeFunction",
          "cloudfront:GetCachePolicy",
          "cloudfront:GetDistribution",
          "cloudfront:GetFunction",
          "cloudfront:GetOriginAccessControl",
          "cloudfront:GetResponseHeadersPolicy",
          "cloudfront:List*",
          "cloudwatch:DescribeAlarms",
          "cloudwatch:ListTagsForResource",
          "cognito-idp:DescribeManagedLoginBranding*",
          "cognito-idp:DescribeUserPool",
          "cognito-idp:DescribeUserPoolClient",
          "cognito-idp:DescribeUserPoolDomain",
          "cognito-idp:GetGroup",
          "cognito-idp:GetUserPoolMfaConfig",
          "ec2:Describe*",
          "eks:Describe*",
          "eks:List*",
          "elasticache:Describe*",
          "elasticache:ListTagsForResource",
          "events:DescribeRule",
          "events:List*",
          "iam:GetInstanceProfile",
          "iam:GetPolicy",
          "iam:GetPolicyVersion",
          "iam:GetRole",
          "iam:GetRolePolicy",
          "iam:List*",
          "kms:DescribeKey",
          "kms:GetKeyPolicy",
          "kms:GetKeyRotationStatus",
          "kms:List*",
          "logs:DescribeLogGroups",
          "logs:ListTagsForResource",
          "rds:Describe*",
          "rds:ListTagsForResource",
          "route53:Get*",
          "route53:List*",
          "s3:GetAccelerateConfiguration",
          "s3:GetBucket*",
          "s3:GetEncryptionConfiguration",
          "s3:GetLifecycleConfiguration",
          "s3:GetReplicationConfiguration",
          "secretsmanager:DescribeSecret",
          "secretsmanager:GetResourcePolicy",
          "ses:GetConfigurationSet",
          "ses:GetEmailIdentity",
          "ses:ListTagsForResource",
          "sns:GetSubscriptionAttributes",
          "sns:GetTopicAttributes",
          "sns:ListTagsForResource",
          "sqs:GetQueueAttributes",
          "sqs:GetQueueUrl",
          "sqs:ListQueueTags",
          "wafv2:GetWebACL",
          "wafv2:ListTagsForResource",
        ]
        Resource = "*"
      },
      {
        Sid       = "ListOwnState"
        Effect    = "Allow"
        Action    = "s3:ListBucket"
        Resource  = "arn:aws:s3:::${var.state_bucket}"
        Condition = { StringLike = { "s3:prefix" = "${var.environment}/*" } }
      },
      {
        Sid      = "ReadOwnState"
        Effect   = "Allow"
        Action   = "s3:GetObject"
        Resource = "arn:aws:s3:::${var.state_bucket}/${var.environment}/*"
      },
      {
        Sid      = "DecryptTerraformState"
        Effect   = "Allow"
        Action   = "kms:Decrypt"
        Resource = "arn:aws:kms:${var.region}:${var.account_id}:key/*"
        Condition = {
          "ForAnyValue:StringEquals" = { "kms:ResourceAliases" = "alias/atlas-tfstate" }
        }
      },
      {
        Sid      = "ReadRunnerToken"
        Effect   = "Allow"
        Action   = "secretsmanager:GetSecretValue"
        Resource = aws_secretsmanager_secret.token.arn
      },
      {
        Sid       = "DecryptRunnerToken"
        Effect    = "Allow"
        Action    = "kms:Decrypt"
        Resource  = var.kms_key_arn
        Condition = { StringEquals = { "kms:ViaService" = "secretsmanager.${var.region}.amazonaws.com" } }
      },
      # AmazonSSMManagedInstanceCore allows reading every parameter in the account.
      {
        Sid         = "DenyParameterValues"
        Effect      = "Deny"
        Action      = "ssm:GetParameter*"
        NotResource = "arn:aws:ssm:${var.region}::parameter/aws/service/*"
      },
    ]
  })
}
