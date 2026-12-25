<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_cluster_name"></a> [cluster\_name](#input\_cluster\_name) | EKS cluster name. It also prefixes the role name. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Workload name, for example karpenter. | `string` | n/a | yes |
| <a name="input_namespace"></a> [namespace](#input\_namespace) | Kubernetes namespace of the service account. | `string` | n/a | yes |
| <a name="input_policies"></a> [policies](#input\_policies) | IAM policy documents as JSON, keyed by a short name. | `map(string)` | n/a | yes |
| <a name="input_service_account"></a> [service\_account](#input\_service\_account) | Kubernetes service account that receives the role. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_role_arn"></a> [role\_arn](#output\_role\_arn) | ARN of the IAM role. |
<!-- END_TF_DOCS -->