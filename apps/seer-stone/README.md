# seer-stone

Remote MCP server exposed through Cloudflare Tunnel for ChatGPT.

## What It Does

This app is the public MCP entrypoint for the homelab setup.

Today it serves three roles:

- exposes a Streamable HTTP MCP endpoint at `/mcp`
- validates auth on each request (stable bearer token, or OAuth + refresh flow)
- aggregates local tools plus proxied upstream MCP tools

Current tool sources:

- local demo tool: `hello_world`
- optional Zhihu tools from `src/zhihu.ts`
- proxied Arch Linux tools from upstream `arch-mcp`

## arch-mcp Integration

`arch-mcp` is not reimplemented here.

Instead, `seer-stone` starts the upstream Python MCP server as a child
process over `stdio`, then re-exposes its tools through this app's public HTTP
MCP server.

Why this shape:

- upstream `arch-mcp` recommends `stdio` as the primary transport
- we keep one public MCP endpoint for ChatGPT
- upstream updates stay cheap: bump the installed `arch-ops-server` version

Reference docs:

- upstream install page: <https://nxk.mintlify.app/arch-mcp/install>
- upstream repo: <https://github.com/nihalxkumar/arch-mcp>

Relevant code:

- bridge: [src/arch-mcp.ts](./src/arch-mcp.ts)
- MCP server registration: [src/index.ts](./src/index.ts)

## Runtime Knobs

Main environment variables:

- `PUBLIC_BASE_URL`: public HTTPS base URL for MCP endpoint and logs
- `HOST`: bind host, usually `0.0.0.0`
- `PORT`: app port, usually `8080`
- `SEER_STONE_AUTH_MODE`: `bearer` (local default) or `oauth` (deployment chart default)
- `SEER_STONE_BEARER_TOKEN`: stable bearer token used by MCP auth middleware (required when `bearer` mode)
- `REDIS_URL`: Redis connection URL used in OAuth mode (required when `oauth` mode)
- `SEER_STONE_OAUTH_ACCESS_TOKEN_TTL_SECONDS`: optional access token TTL in seconds (default `86400`)
- `SEER_STONE_OAUTH_REFRESH_TOKEN_TTL_SECONDS`: optional refresh token TTL in seconds (default `604800`)
- `SEER_STONE_OAUTH_CODE_TTL_SECONDS`: optional auth code TTL in seconds (default `300`)
- `SEER_STONE_OAUTH_STATIC_CLIENT_ID`: optional static OAuth client id for local/dev registration
- `SEER_STONE_OAUTH_STATIC_CLIENT_SECRET`: optional static OAuth client secret for local/dev registration
- `ARCH_MCP_ENABLED`: defaults to enabled; set to `false` to disable the bridge
- `ARCH_MCP_COMMAND`: child-process command for upstream arch-mcp
- `ZHIHU_API_KEY`: enables Zhihu tools when set

`ARCH_MCP_COMMAND` defaults to:

```text
arch-ops-server
```

In the container image we currently install:

```text
arch-ops-server==3.4.0
```

via a Python virtualenv in the Docker image, so startup does not depend on
`uvx` downloading packages at runtime.

## Local Dev

Install Node deps:

```bash
npm ci
```

Run tests:

```bash
npm test
```

Run locally (local default is bearer):

```bash
PUBLIC_BASE_URL=http://localhost:8080 SEER_STONE_AUTH_MODE=bearer SEER_STONE_BEARER_TOKEN=change-me npm run dev
```

If you want the Arch bridge locally, make sure `arch-ops-server` is on `PATH`,
or point `ARCH_MCP_COMMAND` at a specific binary.

Example:

```bash
ARCH_MCP_COMMAND=/path/to/arch-ops-server PUBLIC_BASE_URL=http://localhost:8080 npm run dev
```

For OAuth mode (recommended for long-lived ChatGPT access), add Redis:

```bash
PUBLIC_BASE_URL=http://localhost:8080 SEER_STONE_AUTH_MODE=oauth REDIS_URL=redis://localhost:6379 npm run dev
```

## Deployment Notes

Kubernetes and tunnel wiring live under:

- [../../charts/seer-stone](../../charts/seer-stone)

The current chart enables the Arch bridge by default in
[../../charts/seer-stone/values.yaml](../../charts/seer-stone/values.yaml).
