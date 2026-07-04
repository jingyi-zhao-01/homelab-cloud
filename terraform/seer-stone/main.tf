terraform {
  required_version = ">= 1.5"

  backend "s3" {}

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }

    upstash = {
      source  = "upstash/upstash"
      version = "~> 2.1"
    }

    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

data "aws_ssm_parameter" "upstash_email" {
  count = var.upstash_email == "" ? 1 : 0
  name  = var.upstash_email_parameter_name
}

data "aws_ssm_parameter" "upstash_api_key" {
  count           = var.upstash_api_key == "" ? 1 : 0
  name            = var.upstash_api_key_parameter_name
  with_decryption = true
}

locals {
  upstash_provider_email   = var.upstash_email != "" ? var.upstash_email : nonsensitive(data.aws_ssm_parameter.upstash_email[0].value)
  upstash_provider_api_key = var.upstash_api_key != "" ? var.upstash_api_key : data.aws_ssm_parameter.upstash_api_key[0].value
  ssm_prefix               = "/${var.ssm_path_prefix}"
}

provider "upstash" {
  email   = local.upstash_provider_email
  api_key = local.upstash_provider_api_key
}

resource "random_password" "mcp_bearer_token" {
  length           = 64
  upper            = true
  lower            = true
  numeric          = true
  special          = false
  min_lower        = 12
  min_upper        = 12
  min_numeric      = 12
  override_special = "!@#$%&*_-+="
}

resource "upstash_redis_database" "seer_stone" {
  database_name  = var.upstash_redis_database_name
  region         = var.upstash_redis_region
  tls            = var.upstash_redis_tls
  eviction       = var.upstash_redis_eviction
  auto_scale     = var.upstash_redis_auto_scale
  budget         = var.upstash_redis_budget
  primary_region = var.upstash_redis_region == "global" ? var.upstash_redis_primary_region : null
  read_regions   = var.upstash_redis_region == "global" ? var.upstash_redis_read_regions : null
}

locals {
  upstash_redis_scheme = var.upstash_redis_tls ? "rediss" : "redis"
  upstash_redis_url    = "${local.upstash_redis_scheme}://:${upstash_redis_database.seer_stone.password}@${upstash_redis_database.seer_stone.endpoint}:${upstash_redis_database.seer_stone.port}/0"
}

resource "aws_ssm_parameter" "redis_url" {
  name        = "${local.ssm_prefix}/REDIS_URL"
  type        = "SecureString"
  description = "Upstash REDIS_URL for seer-stone"
  value       = local.upstash_redis_url
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "upstash_redis_endpoint" {
  name        = "${local.ssm_prefix}/UPSTASH_REDIS_ENDPOINT"
  type        = "SecureString"
  description = "Upstash Redis endpoint for seer-stone"
  value       = upstash_redis_database.seer_stone.endpoint
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "upstash_redis_port" {
  name        = "${local.ssm_prefix}/UPSTASH_REDIS_PORT"
  type        = "SecureString"
  description = "Upstash Redis port for seer-stone"
  value       = tostring(upstash_redis_database.seer_stone.port)
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "upstash_redis_password" {
  name        = "${local.ssm_prefix}/UPSTASH_REDIS_PASSWORD"
  type        = "SecureString"
  description = "Upstash Redis password for seer-stone"
  value       = upstash_redis_database.seer_stone.password
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "upstash_redis_rest_token" {
  name        = "${local.ssm_prefix}/UPSTASH_REDIS_REST_TOKEN"
  type        = "SecureString"
  description = "Upstash Redis REST token for seer-stone"
  value       = upstash_redis_database.seer_stone.rest_token
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "upstash_redis_read_only_rest_token" {
  name        = "${local.ssm_prefix}/UPSTASH_REDIS_READ_ONLY_REST_TOKEN"
  type        = "SecureString"
  description = "Upstash Redis read-only REST token for seer-stone"
  value       = upstash_redis_database.seer_stone.read_only_rest_token
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}

resource "aws_ssm_parameter" "mcp_bearer_token" {
  name        = "${local.ssm_prefix}/auth/BEARER_TOKEN"
  type        = "SecureString"
  description = "Stable bearer token for seer-stone MCP auth"
  value       = random_password.mcp_bearer_token.result
  key_id      = var.kms_key_id
  overwrite   = true

  tags = var.ssm_tags
}
