<!-- BEGIN_TF_DOCS -->
## Resources

| Name | Type |
|------|------|

## Inputs

| Name | Description | Type | Default | Required |
|------|-------------|------|---------|:--------:|
| <a name="input_addon_versions"></a> [addon\_versions](#input\_addon\_versions) | Pinned add-on versions by add-on name. Unlisted add-ons use the EKS default for the Kubernetes version. | `map(string)` | `{}` | no |
| <a name="input_admin_role_arns"></a> [admin\_role\_arns](#input\_admin\_role\_arns) | IAM roles that receive cluster administrator access. | `set(string)` | n/a | yes |
| <a name="input_deletion_protection"></a> [deletion\_protection](#input\_deletion\_protection) | Prevent the cluster from being deleted. | `bool` | n/a | yes |
| <a name="input_kms_key_arn"></a> [kms\_key\_arn](#input\_kms\_key\_arn) | KMS key that encrypts Kubernetes secrets and control plane logs. | `string` | n/a | yes |
| <a name="input_kubernetes_version"></a> [kubernetes\_version](#input\_kubernetes\_version) | Kubernetes minor version. | `string` | n/a | yes |
| <a name="input_log_retention_days"></a> [log\_retention\_days](#input\_log\_retention\_days) | Days to keep control plane logs. | `number` | n/a | yes |
| <a name="input_name"></a> [name](#input\_name) | Cluster name, for example atlas-dev. | `string` | n/a | yes |
| <a name="input_public_access_cidrs"></a> [public\_access\_cidrs](#input\_public\_access\_cidrs) | Ranges that may reach the public Kubernetes API endpoint. Empty keeps the endpoint private. | `list(string)` | `[]` | no |
| <a name="input_subnet_ids"></a> [subnet\_ids](#input\_subnet\_ids) | Private application subnets for the control plane interfaces and nodes. | `list(string)` | n/a | yes |
| <a name="input_system_node_group"></a> [system\_node\_group](#input\_system\_node\_group) | Size of the managed node group that runs cluster components. Karpenter provides application nodes. | <pre>object({<br/>    instance_types = list(string)<br/>    min_size       = number<br/>    max_size       = number<br/>  })</pre> | n/a | yes |
| <a name="input_viewer_role_arns"></a> [viewer\_role\_arns](#input\_viewer\_role\_arns) | IAM roles that receive read-only access to the cluster, without secrets. | `set(string)` | `[]` | no |

## Outputs

| Name | Description |
|------|-------------|
| <a name="output_cluster_endpoint"></a> [cluster\_endpoint](#output\_cluster\_endpoint) | Kubernetes API address. |
| <a name="output_cluster_name"></a> [cluster\_name](#output\_cluster\_name) | Cluster name. |
| <a name="output_cluster_security_group_id"></a> [cluster\_security\_group\_id](#output\_cluster\_security\_group\_id) | Security group that EKS creates and shares between the control plane and nodes. |
| <a name="output_deletion_protection"></a> [deletion\_protection](#output\_deletion\_protection) | Whether the cluster is protected from deletion. |
| <a name="output_endpoint_public_access"></a> [endpoint\_public\_access](#output\_endpoint\_public\_access) | Whether the Kubernetes API has a public endpoint. |
| <a name="output_node_role_arn"></a> [node\_role\_arn](#output\_node\_role\_arn) | IAM role for nodes, which Karpenter passes to the nodes it starts. |
| <a name="output_node_role_name"></a> [node\_role\_name](#output\_node\_role\_name) | Name of the node IAM role, for the Karpenter EC2NodeClass. |
<!-- END_TF_DOCS -->