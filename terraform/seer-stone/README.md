# Seer Stone Terraform Stack

This root module provisions the Upstash Redis database used by `seer-stone` and
writes the runtime connection values to AWS SSM Parameter Store.

## Scope

- create one Upstash Redis database for seer-stone
- write Redis runtime values under the configured SSM path (defaults to `/seer-stone`)
- keep auth provider bootstrap credentials in SSM (`/upstash/email`, `/upstash/api_key`)

## What is written to SSM

- `/seer-stone/REDIS_URL`
- `/seer-stone/UPSTASH_REDIS_ENDPOINT`
- `/seer-stone/UPSTASH_REDIS_PORT`
- `/seer-stone/UPSTASH_REDIS_PASSWORD`
- `/seer-stone/UPSTASH_REDIS_REST_TOKEN`
- `/seer-stone/UPSTASH_REDIS_READ_ONLY_REST_TOKEN`
- `/seer-stone/auth/BEARER_TOKEN`

## Example

```bash
cd terraform/seer-stone
terraform init \
  -backend-config="bucket=${TF_STATE_BUCKET}" \
  -backend-config="key=seer-stone/resources/terraform.tfstate" \
  -backend-config="region=${AWS_REGION}" \
  -backend-config="encrypt=true"
terraform plan
terraform apply
```

## Required Configuration

- Secret: `AWS_ACCESS_KEY_ID`
- Secret: `AWS_SECRET_ACCESS_KEY`
- Secret: `TF_STATE_BUCKET`
- Variable: `AWS_REGION`

If `upstash_email` and `upstash_api_key` are not supplied, the stack resolves:

- `${upstash_email_parameter_name}` (default `/upstash/email`)
- `${upstash_api_key_parameter_name}` (default `/upstash/api_key`)

from SSM so provider credentials stay out of CI variables.

Token rotation:

- `terraform taint random_password.mcp_bearer_token`
- `terraform apply`

## GitHub Workflow

This stack is wired to `.github/workflows/terraform-seer-stone-resources.yml`.

Behavior:

- push to `main` touching `terraform/seer-stone/**` triggers automatic `terraform apply`
- `workflow_dispatch` supports `plan`, `apply`, and `destroy`
