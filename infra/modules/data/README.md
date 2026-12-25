<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|
| [aws_arn.cluster](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/arn) | data source |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_cache"></a> [cache](#input\_cache) | Valkey size. Two or more nodes enable failover. | `object({ node_type = string, nodes = number })` | n/a | yes |
| <a name="input_client_security_group_id"></a> [client\_security\_group\_id](#input\_client\_security\_group\_id) | Security group of the EKS nodes and pods. | `string` | n/a | yes |
| <a name="input_database"></a> [database](#input\_database) | Aurora size. Instances counts the writer and fixed readers; max\_readers above that enables auto scaling. | `object({ instance_class = string, instances = number, max_readers = number, backup_days = number })` | n/a | yes |
| <a name="input_deletion_protection"></a> [deletion\_protection](#input\_deletion\_protection) | Protect the database, and keep a final snapshot. | `bool` | n/a | yes |
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | KMS key for data at rest. | `string` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Prefix for resource names, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_subnet_ids"></a> [subnet\_ids](#input\_subnet\_ids) | Private data subnets, one per zone. | `list(string)` | n/a | yes |
| <a name="input_vpc_id"></a> [vpc\_id](#input\_vpc\_id) | VPC ID. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_cluster_dbuser_arn"></a> [cluster\_dbuser\_arn](#output\_cluster\_dbuser\_arn) | ARN prefix for IAM logins directly to Aurora. Append a database user name. |
| <a name="output_database_cluster_arn"></a> [database\_cluster\_arn](#output\_database\_cluster\_arn) | Aurora cluster ARN. |
| <a name="output_database_cluster_identifier"></a> [database\_cluster\_identifier](#output\_database\_cluster\_identifier) | Aurora cluster identifier. |
| <a name="output_database_direct_host"></a> [database\_direct\_host](#output\_database\_direct\_host) | Aurora writer endpoint, for migrations only. |
| <a name="output_database_proxy_name"></a> [database\_proxy\_name](#output\_database\_proxy\_name) | RDS Proxy name, for alarms. |
| <a name="output_database_read_host"></a> [database\_read\_host](#output\_database\_read\_host) | Proxy endpoint for reads. The write endpoint when there is no reader. |
| <a name="output_database_write_host"></a> [database\_write\_host](#output\_database\_write\_host) | Proxy endpoint for reads and writes. |
| <a name="output_proxy_dbuser_arn"></a> [proxy\_dbuser\_arn](#output\_proxy\_dbuser\_arn) | ARN prefix for IAM logins through the proxy. Append a database user name. |
| <a name="output_valkey_connect_arns"></a> [valkey\_connect\_arns](#output\_valkey\_connect\_arns) | ARNs that elasticache:Connect needs. |
| <a name="output_valkey_host"></a> [valkey\_host](#output\_valkey\_host) | Valkey primary endpoint. |
| <a name="output_valkey_replication_group_id"></a> [valkey\_replication\_group\_id](#output\_valkey\_replication\_group\_id) | Replication group ID, used when signing IAM tokens. |
| <a name="output_valkey_user"></a> [valkey\_user](#output\_valkey\_user) | Valkey user that catalog-service signs in as. |
<!-- END_TF_DOCS -->