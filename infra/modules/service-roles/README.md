<!-- BEGIN_TF_DOCS -->
## Resources

No resources.

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_api_host"></a> [api\_host](#input\_api\_host) | Only host name that ExternalDNS may manage. | `string` | n/a | yes |
| <a name="input_cluster_dbuser_arn"></a> [cluster\_dbuser\_arn](#input\_cluster\_dbuser\_arn) | ARN prefix for direct database logins. | `string` | n/a | yes |
| <a name="input_cluster_name"></a> [cluster\_name](#input\_cluster\_name) | EKS cluster name. | `string` | n/a | yes |
| <a name="input_email_arns"></a> [email\_arns](#input\_email\_arns) | SES identity and configuration set. | `list(string)` | n/a | yes |
| <a name="input_email_from"></a> [email\_from](#input\_email\_from) | Only sender address the worker may use. | `string` | n/a | yes |
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | Environment KMS key. | `string` | n/a | yes |
| <a name="input_proxy_dbuser_arn"></a> [proxy\_dbuser\_arn](#input\_proxy\_dbuser\_arn) | ARN prefix for database logins through RDS Proxy. | `string` | n/a | yes |
| <a name="input_queue_arn"></a> [queue\_arn](#input\_queue\_arn) | Notifications queue. | `string` | n/a | yes |
| <a name="input_region"></a> [region](#input\_region) | AWS region. | `string` | n/a | yes |
| <a name="input_topic_arn"></a> [topic\_arn](#input\_topic\_arn) | Order events topic. | `string` | n/a | yes |
| <a name="input_user_pool_arn"></a> [user\_pool\_arn](#input\_user\_pool\_arn) | Cognito user pool. | `string` | n/a | yes |
| <a name="input_valkey_connect_arns"></a> [valkey\_connect\_arns](#input\_valkey\_connect\_arns) | ARNs for elasticache:Connect. | `list(string)` | n/a | yes |
| <a name="input_zone_arn"></a> [zone\_arn](#input\_zone\_arn) | Route 53 zone that ExternalDNS updates. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_role_arns"></a> [role\_arns](#output\_role\_arns) | IAM role ARN for each workload. |
<!-- END_TF_DOCS -->