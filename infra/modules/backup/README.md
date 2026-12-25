<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_database_cluster_arn"></a> [database\_cluster\_arn](#input\_database\_cluster\_arn) | Aurora cluster to back up. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-prod. | `string` | n/a | yes |
| <a name="input_recovery_region"></a> [recovery\_region](#input\_recovery\_region) | Region that receives the backup copy. | `string` | n/a | yes |

## Outputs

No outputs.
<!-- END_TF_DOCS -->