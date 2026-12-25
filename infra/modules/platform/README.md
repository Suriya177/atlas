<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|
| [aws_route53_zone.this](https://registry.terraform.io/providers/hashicorp/aws/latest/docs/data-sources/route53_zone) | data source |

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_account_id"></a> [account\_id](#input\_account\_id) | AWS account ID, shared by all environments. | `string` | n/a | yes |
| <a name="input_availability_zones"></a> [availability\_zones](#input\_availability\_zones) | Three Availability Zones in the region. | `list(string)` | n/a | yes |
| <a name="input_cache"></a> [cache](#input\_cache) | Valkey size. | `object({ node_type = string, nodes = number })` | n/a | yes |
| <a name="input_cluster_admin_role_arns"></a> [cluster\_admin\_role\_arns](#input\_cluster\_admin\_role\_arns) | IAM roles with Kubernetes administrator access. | `set(string)` | n/a | yes |
| <a name="input_cluster_viewer_role_arns"></a> [cluster\_viewer\_role\_arns](#input\_cluster\_viewer\_role\_arns) | IAM roles with read-only Kubernetes access. | `set(string)` | `[]` | no |
| <a name="input_database"></a> [database](#input\_database) | Aurora size. | `object({ instance_class = string, instances = number, max_readers = number, backup_days = number })` | n/a | yes |
| <a name="input_deletion_protection"></a> [deletion\_protection](#input\_deletion\_protection) | Protect the cluster from deletion, and keep deleted secrets recoverable for 30 days. | `bool` | n/a | yes |
| <a name="input_domain"></a> [domain](#input\_domain) | Base domain of the environment, for example dev.example.com. | `string` | n/a | yes |
| <a name="input_environment"></a> [environment](#input\_environment) | Environment name: dev, staging or prod. | `string` | n/a | yes |
| <a name="input_gitlab_url"></a> [gitlab\_url](#input\_gitlab\_url) | Address of the self-managed GitLab server. | `string` | n/a | yes |
| <a name="input_interface_endpoint_services"></a> [interface\_endpoint\_services](#input\_interface\_endpoint\_services) | AWS services reached through interface VPC endpoints instead of NAT. | `set(string)` | `[]` | no |
| <a name="input_kubernetes_api_public_cidrs"></a> [kubernetes\_api\_public\_cidrs](#input\_kubernetes\_api\_public\_cidrs) | Ranges allowed to reach a public Kubernetes API endpoint. Empty keeps it private. | `list(string)` | `[]` | no |
| <a name="input_kubernetes_version"></a> [kubernetes\_version](#input\_kubernetes\_version) | Kubernetes minor version. | `string` | `"1.36"` | no |
| <a name="input_log_retention_days"></a> [log\_retention\_days](#input\_log\_retention\_days) | Days to keep logs. | `number` | n/a | yes |
| <a name="input_nat_gateway_per_az"></a> [nat\_gateway\_per\_az](#input\_nat\_gateway\_per\_az) | One NAT gateway per zone (true) or one for the environment (false). | `bool` | n/a | yes |
| <a name="input_recovery_region"></a> [recovery\_region](#input\_recovery\_region) | Second region for database copies. Null turns the copies off. | `string` | `null` | no |
| <a name="input_region"></a> [region](#input\_region) | AWS region. | `string` | n/a | yes |
| <a name="input_runner_instance_type"></a> [runner\_instance\_type](#input\_runner\_instance\_type) | Arm64 instance type for the GitLab runner. | `string` | `"t4g.medium"` | no |
| <a name="input_runner_pushes_images"></a> [runner\_pushes\_images](#input\_runner\_pushes\_images) | Let this environment's runner publish container images. Enable it in one environment. | `bool` | `false` | no |
| <a name="input_state_bucket"></a> [state\_bucket](#input\_state\_bucket) | Terraform state bucket name. | `string` | n/a | yes |
| <a name="input_system_node_group"></a> [system\_node\_group](#input\_system\_node\_group) | Size of the node group for cluster components. | <pre>object({<br/>    instance_types = list(string)<br/>    min_size       = number<br/>    max_size       = number<br/>  })</pre> | n/a | yes |
| <a name="input_vpc_cidr"></a> [vpc\_cidr](#input\_vpc\_cidr) | VPC range. Must differ between environments. | `string` | n/a | yes |
| <a name="input_watch_ses_reputation"></a> [watch\_ses\_reputation](#input\_watch\_ses\_reputation) | Page on account-wide SES bounce and complaint rates. Enable it in one environment. | `bool` | `false` | no |
| <a name="input_zone_name"></a> [zone\_name](#input\_zone\_name) | Route 53 zone shared by all environments. | `string` | n/a | yes |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_application"></a> [application](#output\_application) | Values for the service Helm charts, frontend build and pipelines. |
| <a name="output_cluster"></a> [cluster](#output\_cluster) | Cluster and node role details used by Helm and Phase 2. |
| <a name="output_controllers"></a> [controllers](#output\_controllers) | Values for the controller Helm charts. |
| <a name="output_kms_key_arn"></a> [kms\_key\_arn](#output\_kms\_key\_arn) | Environment encryption key. |
| <a name="output_network"></a> [network](#output\_network) | VPC and subnet IDs, and the NAT gateway count. |
| <a name="output_runner"></a> [runner](#output\_runner) | GitLab runner details. |
<!-- END_TF_DOCS -->