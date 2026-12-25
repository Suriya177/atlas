<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|
| [aws_cloudfront_cache_policy.optimized](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/cloudfront_cache_policy) | data source |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_account_id"></a> [account\_id](#input\_account\_id) | AWS account ID, used in the bucket name. | `string` | n/a | yes |
| <a name="input_domain"></a> [domain](#input\_domain) | Base domain of the environment. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_region"></a> [region](#input\_region) | AWS region. | `string` | n/a | yes |
| <a name="input_zone_id"></a> [zone\_id](#input\_zone\_id) | Route 53 zone that holds the domain. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_api_certificate_arn"></a> [api\_certificate\_arn](#output\_api\_certificate\_arn) | Regional certificate for the API Ingress. |
| <a name="output_api_web_acl_arn"></a> [api\_web\_acl\_arn](#output\_api\_web\_acl\_arn) | Web ACL for the API Ingress. |
| <a name="output_distribution_arn"></a> [distribution\_arn](#output\_distribution\_arn) | CloudFront distribution ARN. |
| <a name="output_distribution_id"></a> [distribution\_id](#output\_distribution\_id) | CloudFront distribution ID. |
| <a name="output_frontend_bucket"></a> [frontend\_bucket](#output\_frontend\_bucket) | Bucket for the built frontend. |
| <a name="output_frontend_bucket_arn"></a> [frontend\_bucket\_arn](#output\_frontend\_bucket\_arn) | Frontend bucket ARN. |
| <a name="output_global_certificate_arn"></a> [global\_certificate\_arn](#output\_global\_certificate\_arn) | Certificate in us-east-1 for CloudFront and Cognito. |
<!-- END_TF_DOCS -->