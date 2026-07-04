variable "aws_region" {
  description = "AWS region where seer-stone SSM parameters are created."
  type        = string
  default     = "us-west-1"
}

variable "ssm_path_prefix" {
  description = "SSM parameter path prefix. Parameters are created under /<prefix>/KEY."
  type        = string
  default     = "seer-stone"
}

variable "kms_key_id" {
  description = "KMS key ID or alias used to encrypt SecureString parameters. Leave empty to use AWS-managed default key."
  type        = string
  default     = ""
}

variable "ssm_tags" {
  description = "Tags applied to seer-stone SSM parameters."
  type        = map(string)
  default = {
    project    = "seer-stone"
    managed_by = "terraform"
  }
}

variable "upstash_email" {
  description = "Optional direct override for the Upstash account email used by the Terraform provider. Leave empty to read from SSM."
  type        = string
  default     = ""
}

variable "upstash_api_key" {
  description = "Optional direct override for the Upstash API key used by the Terraform provider. Leave empty to read from SSM."
  type        = string
  sensitive   = true
  default     = ""
}

variable "upstash_email_parameter_name" {
  description = "SSM parameter name containing the Upstash account email for provider bootstrap."
  type        = string
  default     = "/upstash/email"
}

variable "upstash_api_key_parameter_name" {
  description = "SSM parameter name containing the Upstash API key for provider bootstrap."
  type        = string
  default     = "/upstash/api_key"
}

variable "upstash_redis_database_name" {
  description = "Logical database name for seer-stone Redis."
  type        = string
  default     = "seer-stone"
}

variable "upstash_redis_region" {
  description = "Upstash Redis topology selector."
  type        = string
  default     = "global"
}

variable "upstash_redis_primary_region" {
  description = "Primary region when upstash_redis_region is set to global."
  type        = string
  default     = "us-west-1"
}

variable "upstash_redis_read_regions" {
  description = "Optional read replica regions when upstash_redis_region is global."
  type        = set(string)
  default     = []
}

variable "upstash_redis_tls" {
  description = "Whether to require TLS for the Upstash endpoint."
  type        = bool
  default     = true
}

variable "upstash_redis_eviction" {
  description = "Whether to enable eviction when the Upstash database reaches max size."
  type        = bool
  default     = false
}

variable "upstash_redis_auto_scale" {
  description = "Whether Upstash should automatically upgrade the Redis plan when quotas are reached."
  type        = bool
  default     = false
}

variable "upstash_redis_budget" {
  description = "Monthly budget in USD for the seer-stone Upstash Redis database."
  type        = number
  default     = 20
}
