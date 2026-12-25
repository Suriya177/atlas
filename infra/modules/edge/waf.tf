locals {
  managed_rules = {
    AWSManagedRulesAmazonIpReputationList = 10
    AWSManagedRulesCommonRuleSet          = 20
    AWSManagedRulesKnownBadInputsRuleSet  = 30
  }

  web_acls = {
    frontend = { scope = "CLOUDFRONT", region = "us-east-1", rules = local.managed_rules, api = false }
    api      = { scope = "REGIONAL", region = var.region, rules = merge(local.managed_rules, { AWSManagedRulesSQLiRuleSet = 40 }), api = true }
  }
}

resource "aws_wafv2_web_acl" "this" {
  for_each = local.web_acls

  name   = "${var.name}-${each.key}"
  scope  = each.value.scope
  region = each.value.region

  default_action {
    allow {}
  }

  dynamic "rule" {
    for_each = each.value.rules

    content {
      name     = rule.key
      priority = rule.value

      # New rules only count matches. Change count to none after checking that
      # they do not match real users.
      override_action {
        count {}
      }

      statement {
        managed_rule_group_statement {
          vendor_name = "AWS"
          name        = rule.key
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = rule.key
        sampled_requests_enabled   = true
      }
    }
  }

  # Limits are per IP address over five minutes.
  rule {
    name     = "rate-limit"
    priority = 1

    action {
      block {}
    }

    statement {
      rate_based_statement {
        limit              = 2000
        aggregate_key_type = "IP"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "rate-limit"
      sampled_requests_enabled   = true
    }
  }

  dynamic "rule" {
    for_each = each.value.api ? [1] : []

    content {
      name     = "order-rate-limit"
      priority = 2

      action {
        block {}
      }

      statement {
        rate_based_statement {
          limit              = 100
          aggregate_key_type = "IP"

          scope_down_statement {
            and_statement {
              statement {
                byte_match_statement {
                  search_string         = "/v1/orders"
                  positional_constraint = "EXACTLY"

                  field_to_match {
                    uri_path {}
                  }

                  text_transformation {
                    priority = 0
                    type     = "NONE"
                  }
                }
              }

              statement {
                byte_match_statement {
                  search_string         = "POST"
                  positional_constraint = "EXACTLY"

                  field_to_match {
                    method {}
                  }

                  text_transformation {
                    priority = 0
                    type     = "NONE"
                  }
                }
              }
            }
          }
        }
      }

      visibility_config {
        cloudwatch_metrics_enabled = true
        metric_name                = "order-rate-limit"
        sampled_requests_enabled   = true
      }
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "${var.name}-${each.key}"
    sampled_requests_enabled   = true
  }
}
