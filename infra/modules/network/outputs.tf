output "vpc_id" {
  description = "VPC ID."
  value       = aws_vpc.this.id
}

output "public_subnet_ids" {
  description = "Public subnet IDs, for the load balancer."
  value       = [for az in var.availability_zones : aws_subnet.public[az].id]
}

output "app_subnet_ids" {
  description = "Private application subnet IDs, for nodes, pods and the runner."
  value       = [for az in var.availability_zones : aws_subnet.app[az].id]

  # Instances in these subnets need the internet as soon as they boot.
  depends_on = [
    aws_route.app_nat,
    aws_route.public_internet,
    aws_route_table_association.app,
    aws_route_table_association.public,
  ]
}

output "data_subnet_ids" {
  description = "Private data subnet IDs, for Aurora, RDS Proxy and Valkey."
  value       = [for az in var.availability_zones : aws_subnet.data[az].id]
}

output "nat_gateway_count" {
  description = "Number of NAT gateways. Each one uses an Elastic IP."
  value       = length(aws_nat_gateway.this)
}
