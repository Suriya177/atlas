# CloudFront and Cognito read certificates only from us-east-1. The load balancer
# needs one in its own region.
locals {
  certificates = {
    global   = { region = "us-east-1", name = "app.${var.domain}", alternatives = ["auth.${var.domain}", var.domain] }
    regional = { region = var.region, name = "api.${var.domain}", alternatives = [] }
  }
}

resource "aws_acm_certificate" "this" {
  for_each = local.certificates

  region                    = each.value.region
  domain_name               = each.value.name
  subject_alternative_names = each.value.alternatives
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

locals {
  # Domain names are known before apply, so they are safe as for_each keys.
  validation_domains = {
    for item in flatten([
      for key, cert in local.certificates : [
        for name in concat([cert.name], cert.alternatives) : { certificate = key, name = name }
      ]
    ]) : item.name => item.certificate
  }
}

resource "aws_route53_record" "validation" {
  for_each = local.validation_domains

  zone_id         = var.zone_id
  allow_overwrite = true
  ttl             = 300

  name    = one([for option in aws_acm_certificate.this[each.value].domain_validation_options : option.resource_record_name if option.domain_name == each.key])
  type    = one([for option in aws_acm_certificate.this[each.value].domain_validation_options : option.resource_record_type if option.domain_name == each.key])
  records = [one([for option in aws_acm_certificate.this[each.value].domain_validation_options : option.resource_record_value if option.domain_name == each.key])]
}

resource "aws_acm_certificate_validation" "this" {
  for_each = local.certificates

  region                  = each.value.region
  certificate_arn         = aws_acm_certificate.this[each.key].arn
  validation_record_fqdns = [for name, certificate in local.validation_domains : aws_route53_record.validation[name].fqdn if certificate == each.key]
}
