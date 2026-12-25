<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_certificate_arn"></a> [certificate\_arn](#input\_certificate\_arn) | Certificate in us-east-1 that covers auth.<domain>. | `string` | n/a | yes |
| <a name="input_deletion_protection"></a> [deletion\_protection](#input\_deletion\_protection) | Protect the user pool from deletion. | `bool` | n/a | yes |
| <a name="input_domain"></a> [domain](#input\_domain) | Base domain of the environment. Sign-in uses auth.<domain>. | `string` | n/a | yes |
| <a name="input_email_identity_arn"></a> [email\_identity\_arn](#input\_email\_identity\_arn) | SES identity that sends verification emails. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_zone_id"></a> [zone\_id](#input\_zone\_id) | Route 53 zone that holds the domain. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_client_id"></a> [client\_id](#output\_client\_id) | App client ID for the frontend and token checks. |
| <a name="output_issuer"></a> [issuer](#output\_issuer) | Token issuer that services expect. |
| <a name="output_user_pool_arn"></a> [user\_pool\_arn](#output\_user\_pool\_arn) | User pool ARN. |
| <a name="output_user_pool_id"></a> [user\_pool\_id](#output\_user\_pool\_id) | User pool ID. |
<!-- END_TF_DOCS -->