resource "aws_security_group" "proxy" {
  name        = "${var.name}-rds-proxy"
  description = "RDS Proxy"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-rds-proxy" }
}

resource "aws_vpc_security_group_ingress_rule" "proxy_from_pods" {
  security_group_id            = aws_security_group.proxy.id
  description                  = "Application pods"
  referenced_security_group_id = var.client_security_group_id
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
}

resource "aws_vpc_security_group_egress_rule" "proxy_to_aurora" {
  security_group_id            = aws_security_group.proxy.id
  description                  = "Aurora"
  referenced_security_group_id = aws_security_group.aurora.id
  from_port                    = 5432
  to_port                      = 5432
  ip_protocol                  = "tcp"
}

locals {
  service_database_users = ["atlas_users", "atlas_catalog", "atlas_orders", "atlas_notifications"]
}

resource "aws_iam_role" "proxy" {
  name = "${var.name}-rds-proxy"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "rds.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
}

data "aws_arn" "cluster" {
  arn = aws_rds_cluster.this.arn
}

locals {
  dbuser_prefix = "arn:aws:rds-db:${data.aws_arn.cluster.region}:${data.aws_arn.cluster.account}:dbuser"
}

resource "aws_iam_role_policy" "proxy" {
  name = "connect-to-aurora"
  role = aws_iam_role.proxy.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = "rds-db:connect"
      Resource = [for user in local.service_database_users : "${local.dbuser_prefix}:${aws_rds_cluster.this.cluster_resource_id}/${user}"]
    }]
  })
}

# IAM login is used on both sides of the proxy, so no database passwords exist
# for the services.
resource "aws_db_proxy" "this" {
  name                   = var.name
  engine_family          = "POSTGRESQL"
  role_arn               = aws_iam_role.proxy.arn
  vpc_subnet_ids         = var.subnet_ids
  vpc_security_group_ids = [aws_security_group.proxy.id]
  default_auth_scheme    = "IAM_AUTH"
  require_tls            = true
  idle_client_timeout    = 1800
}

resource "aws_db_proxy_default_target_group" "this" {
  db_proxy_name = aws_db_proxy.this.name

  connection_pool_config {
    max_connections_percent      = 80
    max_idle_connections_percent = 20
    connection_borrow_timeout    = 5
  }
}

resource "aws_db_proxy_target" "this" {
  db_proxy_name         = aws_db_proxy.this.name
  target_group_name     = aws_db_proxy_default_target_group.this.name
  db_cluster_identifier = aws_rds_cluster.this.cluster_identifier

  depends_on = [aws_rds_cluster_instance.this]
}

# The proxy's default endpoint covers only two zones. These cover all three.
resource "aws_db_proxy_endpoint" "this" {
  for_each = merge(
    { write = "READ_WRITE" },
    var.database.instances > 1 ? { read = "READ_ONLY" } : {},
  )

  db_proxy_name          = aws_db_proxy.this.name
  db_proxy_endpoint_name = "${var.name}-${each.key}"
  target_role            = each.value
  vpc_subnet_ids         = var.subnet_ids
  vpc_security_group_ids = [aws_security_group.proxy.id]
}
