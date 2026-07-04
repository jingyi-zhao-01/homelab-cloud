export type SeerStoneOauthConfig = {
  redisUrl: string;
  accessTokenTtlSec: number;
  refreshTokenTtlSec: number;
  authCodeTtlSec: number;
  publicBaseUrl: URL;
  staticClientId?: string;
  staticClientSecret?: string;
};

export type SeerStoneServerConfig = {
  port: number;
  bindHost: string;
  publicBaseUrl: URL;
  seerStoneBearerToken?: string;
  seerStoneAuthMode: "bearer" | "oauth";
  seerStoneOauth?: SeerStoneOauthConfig;
  zhihuApiKey: string | undefined;
};

export function loadSeerStoneServerConfig(env: NodeJS.ProcessEnv = process.env): SeerStoneServerConfig {
  const publicBaseUrl = getRequiredUrl(env, "PUBLIC_BASE_URL");
  const authMode = normalizeAuthMode(getOptionalEnv(env, "SEER_STONE_AUTH_MODE", "bearer"));
  const seerStoneBearerToken =
    authMode === "bearer" ? getRequiredEnv(env, "SEER_STONE_BEARER_TOKEN") : undefined;
  const oauthConfig = createOAuthConfig(env, authMode, publicBaseUrl);

  return {
    port: Number.parseInt(env.PORT ?? "8080", 10),
    bindHost: env.HOST ?? "0.0.0.0",
    publicBaseUrl,
    seerStoneBearerToken,
    seerStoneAuthMode: authMode,
    seerStoneOauth: oauthConfig,
    zhihuApiKey: env.ZHIHU_API_KEY
  };
}

function normalizeAuthMode(value: string): "bearer" | "oauth" {
  return value === "oauth" ? "oauth" : "bearer";
}

function createOAuthConfig(env: NodeJS.ProcessEnv, authMode: string, publicBaseUrl: URL): SeerStoneOauthConfig | undefined {
  if (authMode !== "oauth") {
    return undefined;
  }

  const redisUrl = getRequiredEnv(env, "REDIS_URL");

  return {
    redisUrl,
    publicBaseUrl,
    accessTokenTtlSec: parseEnvInt(env, "SEER_STONE_OAUTH_ACCESS_TOKEN_TTL_SECONDS", 24 * 60 * 60),
    refreshTokenTtlSec: parseEnvInt(env, "SEER_STONE_OAUTH_REFRESH_TOKEN_TTL_SECONDS", 7 * 24 * 60 * 60),
    authCodeTtlSec: parseEnvInt(env, "SEER_STONE_OAUTH_CODE_TTL_SECONDS", 5 * 60),
    staticClientId: getOptionalEnv(env, "SEER_STONE_OAUTH_STATIC_CLIENT_ID") || undefined,
    staticClientSecret: getOptionalEnv(env, "SEER_STONE_OAUTH_STATIC_CLIENT_SECRET") || undefined,
  };
}

function getRequiredUrl(env: NodeJS.ProcessEnv, name: string): URL {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is required`);
  }

  return new URL(value);
}

function getRequiredEnv(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required`);
  }

  return value;
}

function getOptionalEnv(env: NodeJS.ProcessEnv, name: string, fallback = ""): string {
  const value = env[name]?.trim();
  return value === "" ? fallback : value ?? fallback;
}

function parseEnvInt(env: NodeJS.ProcessEnv, name: string, fallback: number): number {
  const parsed = Number.parseInt(env[name] ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
