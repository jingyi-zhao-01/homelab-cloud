export type SeerStoneServerConfig = {
  port: number;
  bindHost: string;
  publicBaseUrl: URL;
  seerStoneBearerToken: string;
  zhihuApiKey: string | undefined;
};

export function loadSeerStoneServerConfig(env: NodeJS.ProcessEnv = process.env): SeerStoneServerConfig {
  return {
    port: Number.parseInt(env.PORT ?? "8080", 10),
    bindHost: env.HOST ?? "0.0.0.0",
    publicBaseUrl: getRequiredUrl(env, "PUBLIC_BASE_URL"),
    seerStoneBearerToken: getRequiredEnv(env, "SEER_STONE_BEARER_TOKEN"),
    zhihuApiKey: env.ZHIHU_API_KEY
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
