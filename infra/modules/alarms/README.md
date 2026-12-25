<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_database_cluster_identifier"></a> [database\_cluster\_identifier](#input\_database\_cluster\_identifier) | Aurora cluster to watch. | `string` | n/a | yes |
| <a name="input_database_proxy_name"></a> [database\_proxy\_name](#input\_database\_proxy\_name) | RDS Proxy to watch. | `string` | n/a | yes |
| <a name="input_dead_letter_queue_names"></a> [dead\_letter\_queue\_names](#input\_dead\_letter\_queue\_names) | Dead-letter queues to watch. | `map(string)` | n/a | yes |
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | KMS key that encrypts the alert topic. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_queue_name"></a> [queue\_name](#input\_queue\_name) | Notifications queue to watch. | `string` | n/a | yes |
| <a name="input_watch_ses_reputation"></a> [watch\_ses\_reputation](#input\_watch\_ses\_reputation) | Alarm on SES bounce and complaint rates. They cover the whole account, so enable it in one environment. | `bool` | `false` | no |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_topic_arn"></a> [topic\_arn](#output\_topic\_arn) | Alert topic. Subscribe the on-call tool to it. |
<!-- END_TF_DOCS -->