<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | KMS key that encrypts the topic and queues. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_dead_letter_queue_names"></a> [dead\_letter\_queue\_names](#output\_dead\_letter\_queue\_names) | Dead-letter queue names. |
| <a name="output_queue_arn"></a> [queue\_arn](#output\_queue\_arn) | Notifications queue ARN. |
| <a name="output_queue_name"></a> [queue\_name](#output\_queue\_name) | Notifications queue name. |
| <a name="output_queue_url"></a> [queue\_url](#output\_queue\_url) | Notifications queue URL. |
| <a name="output_topic_arn"></a> [topic\_arn](#output\_topic\_arn) | Order events topic. |
<!-- END_TF_DOCS -->