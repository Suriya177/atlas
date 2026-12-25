resource "aws_security_group" "valkey" {
  name        = "${var.name}-valkey"
  description = "ElastiCache for Valkey"
  vpc_id      = var.vpc_id

  tags = { Name = "${var.name}-valkey" }
}

resource "aws_vpc_security_group_ingress_rule" "valkey_from_pods" {
  security_group_id            = aws_security_group.valkey.id
  description                  = "Application pods"
  referenced_security_group_id = var.client_security_group_id
  from_port                    = 6379
  to_port                      = 6379
  ip_protocol                  = "tcp"
}

resource "aws_elasticache_subnet_group" "this" {
  name       = var.name
  subnet_ids = var.subnet_ids
}

# Catalog data is disposable, so any key may be evicted when memory is full.
resource "aws_elasticache_parameter_group" "this" {
  name   = "${var.name}-valkey9"
  family = "valkey9"

  parameter {
    name  = "maxmemory-policy"
    value = "allkeys-lru"
  }
}

resource "aws_elasticache_user" "catalog" {
  user_id       = "${var.name}-catalog"
  user_name     = "${var.name}-catalog"
  engine        = "valkey"
  access_string = "on ~catalog:* -@all +@read +@write +@connection -@dangerous"

  authentication_mode {
    type = "iam"
  }
}

resource "aws_elasticache_user_group" "this" {
  user_group_id = var.name
  engine        = "valkey"
  user_ids      = [aws_elasticache_user.catalog.user_id]
}

resource "aws_elasticache_replication_group" "this" {
  replication_group_id       = var.name
  description                = "Catalog cache"
  engine                     = "valkey"
  engine_version             = "9.1"
  node_type                  = var.cache.node_type
  num_cache_clusters         = var.cache.nodes
  automatic_failover_enabled = var.cache.nodes > 1
  multi_az_enabled           = var.cache.nodes > 1
  parameter_group_name       = aws_elasticache_parameter_group.this.name
  subnet_group_name          = aws_elasticache_subnet_group.this.name
  security_group_ids         = [aws_security_group.valkey.id]
  user_group_ids             = [aws_elasticache_user_group.this.user_group_id]
  transit_encryption_enabled = true
  at_rest_encryption_enabled = true
  kms_key_id                 = var.kms_key_arn
}
