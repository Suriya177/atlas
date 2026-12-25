output "database_write_host" {
  description = "Proxy endpoint for reads and writes."
  value       = aws_db_proxy_endpoint.this["write"].endpoint
}

output "database_read_host" {
  description = "Proxy endpoint for reads. The write endpoint when there is no reader."
  value       = try(aws_db_proxy_endpoint.this["read"].endpoint, aws_db_proxy_endpoint.this["write"].endpoint)
}

output "database_direct_host" {
  description = "Aurora writer endpoint, for migrations only."
  value       = aws_rds_cluster.this.endpoint
}

output "database_cluster_arn" {
  description = "Aurora cluster ARN."
  value       = aws_rds_cluster.this.arn
}

output "database_cluster_identifier" {
  description = "Aurora cluster identifier."
  value       = aws_rds_cluster.this.cluster_identifier
}

output "proxy_dbuser_arn" {
  description = "ARN prefix for IAM logins through the proxy. Append a database user name."
  value       = "${local.dbuser_prefix}:${element(split(":", aws_db_proxy.this.arn), 6)}"
}

output "cluster_dbuser_arn" {
  description = "ARN prefix for IAM logins directly to Aurora. Append a database user name."
  value       = "${local.dbuser_prefix}:${aws_rds_cluster.this.cluster_resource_id}"
}

output "valkey_host" {
  description = "Valkey primary endpoint."
  value       = aws_elasticache_replication_group.this.primary_endpoint_address
}

output "valkey_user" {
  description = "Valkey user that catalog-service signs in as."
  value       = aws_elasticache_user.catalog.user_name
}

output "valkey_connect_arns" {
  description = "ARNs that elasticache:Connect needs."
  value       = [aws_elasticache_replication_group.this.arn, aws_elasticache_user.catalog.arn]
}

output "valkey_replication_group_id" {
  description = "Replication group ID, used when signing IAM tokens."
  value       = aws_elasticache_replication_group.this.replication_group_id
}

output "database_proxy_name" {
  description = "RDS Proxy name, for alarms."
  value       = aws_db_proxy.this.name
}
