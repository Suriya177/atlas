<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_account_id"></a> [account\_id](#input\_account\_id) | AWS account ID. | `string` | n/a | yes |
| <a name="input_allow_image_builds"></a> [allow\_image\_builds](#input\_allow\_image\_builds) | Let job containers run rootless BuildKit, which needs seccomp=unconfined. Applies to every job. | `bool` | `false` | no |
| <a name="input_cluster_security_group_id"></a> [cluster\_security\_group\_id](#input\_cluster\_security\_group\_id) | EKS cluster security group, opened to this host on port 443. | `string` | n/a | yes |
| <a name="input_concurrent_jobs"></a> [concurrent\_jobs](#input\_concurrent\_jobs) | Jobs the runner may run at once. | `number` | `2` | no |
| <a name="input_environment"></a> [environment](#input\_environment) | Environment name. | `string` | n/a | yes |
| <a name="input_gitlab_url"></a> [gitlab\_url](#input\_gitlab\_url) | Address of the self-managed GitLab server. | `string` | n/a | yes |
| <a name="input_instance_type"></a> [instance\_type](#input\_instance\_type) | Arm64 instance type. | `string` | n/a | yes |
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | KMS key that encrypts the runner token. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_region"></a> [region](#input\_region) | AWS region. | `string` | n/a | yes |
| <a name="input_secret_recovery_days"></a> [secret\_recovery\_days](#input\_secret\_recovery\_days) | Days a deleted runner token secret can be restored. Zero deletes it at once. | `number` | `30` | no |
| <a name="input_state_bucket"></a> [state\_bucket](#input\_state\_bucket) | Terraform state bucket. The runner can read only this environment's state. | `string` | n/a | yes |
| <a name="input_subnet_ids"></a> [subnet\_ids](#input\_subnet\_ids) | Private subnets for the runner. They need a route to GitLab. | `list(string)` | n/a | yes |
| <a name="input_vpc_id"></a> [vpc\_id](#input\_vpc\_id) | VPC that holds the runner. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_autoscaling_group_name"></a> [autoscaling\_group\_name](#output\_autoscaling\_group\_name) | Auto Scaling group, used to find the instance for Session Manager. |
| <a name="output_role_name"></a> [role\_name](#output\_role\_name) | Runner IAM role name. |
| <a name="output_token_secret_name"></a> [token\_secret\_name](#output\_token\_secret\_name) | Secret that must hold the runner token before the first boot. |
<!-- END_TF_DOCS -->