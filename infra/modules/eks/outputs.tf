output "cluster_name" {
  description = "Cluster name."
  value       = aws_eks_cluster.this.name
}

output "cluster_endpoint" {
  description = "Kubernetes API address."
  value       = aws_eks_cluster.this.endpoint
}

output "cluster_security_group_id" {
  description = "Security group that EKS creates and shares between the control plane and nodes."
  value       = aws_eks_cluster.this.vpc_config[0].cluster_security_group_id
}

output "endpoint_public_access" {
  description = "Whether the Kubernetes API has a public endpoint."
  value       = aws_eks_cluster.this.vpc_config[0].endpoint_public_access
}

output "deletion_protection" {
  description = "Whether the cluster is protected from deletion."
  value       = aws_eks_cluster.this.deletion_protection
}

output "node_role_arn" {
  description = "IAM role for nodes, which Karpenter passes to the nodes it starts."
  value       = aws_iam_role.node.arn
}

output "node_role_name" {
  description = "Name of the node IAM role, for the Karpenter EC2NodeClass."
  value       = aws_iam_role.node.name
}

output "oidc_issuer" {
  description = "Issuer of service account tokens. Services verify internal callers against it."
  value       = try(aws_eks_cluster.this.identity[0].oidc[0].issuer, null)
}
