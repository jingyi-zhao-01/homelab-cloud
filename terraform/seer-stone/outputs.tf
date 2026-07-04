output "upstash_redis_database_id" {
  description = "Upstash Redis database ID."
  value       = upstash_redis_database.seer_stone.database_id
}

output "upstash_redis_endpoint" {
  description = "Upstash Redis endpoint hostname."
  value       = upstash_redis_database.seer_stone.endpoint
}

output "upstash_redis_port" {
  description = "Upstash Redis port."
  value       = upstash_redis_database.seer_stone.port
}

output "upstash_redis_password" {
  description = "Upstash Redis password."
  value       = upstash_redis_database.seer_stone.password
  sensitive   = true
}

output "upstash_redis_rest_token" {
  description = "Upstash Redis REST token."
  value       = upstash_redis_database.seer_stone.rest_token
  sensitive   = true
}

output "upstash_redis_read_only_rest_token" {
  description = "Upstash Redis read-only REST token."
  value       = upstash_redis_database.seer_stone.read_only_rest_token
  sensitive   = true
}

output "redis_url" {
  description = "Redis URL used by workloads."
  value       = local.upstash_redis_url
  sensitive   = true
}

output "ssm_parameter_path_prefix" {
  description = "SSM path prefix under which parameters are stored."
  value       = local.ssm_prefix
}

output "mcp_bearer_token_ssm_parameter" {
  description = "SSM parameter containing the stable seer-stone MCP bearer token."
  value       = aws_ssm_parameter.mcp_bearer_token.name
}
