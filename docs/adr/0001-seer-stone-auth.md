# ADR 0001: seer-stone 鉴权策略（个人版）

- Status: Accepted
- Date: 2026-07-04
- Scope: 个人日常使用，优先简单和稳定

## 结论

- 默认支持两种模式：
  - `SEER_STONE_AUTH_MODE=bearer`：用单一环境变量 `SEER_STONE_BEARER_TOKEN`（兼容简单接入）
  - `SEER_STONE_AUTH_MODE=oauth`：用 OAuth 授权码 + access token + refresh token
- 部署 chart 已默认设置 `SEER_STONE_AUTH_MODE=oauth`，默认走持久化 token；如需更稳妥可切回 bearer

## Redis 持久化（核心）

OAuth 模式会创建 `RedisOAuthProvider`，并把这些对象写进 Redis（`REDIS_URL` 指向 Upstash）：

- `code`：授权码（短 TTL）
- `access token`
- `refresh token`
- 已注册客户端（用于 OAuth 客户端发现与复用）

其中 access/refresh token 写入后会跨服务重启保留，这就是“手动重连次数减少”的关键。

## 个人场景

1. 先保证能用、可恢复，不引入复杂多租户体系；
2. 维持和现有 chart/terraform 的连接链路；
3. 需要时还能无缝回退到 bearer。

## 局限

1. 这是个人单租户语义：没做细粒度账号/审计分离；
2. refresh/token 逻辑是轻量实现；不是企业级安全加固版；
3. Redis 不可用时 OAuth 需要回退（或临时切回 bearer）。
