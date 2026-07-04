import { requireBearerAuth } from "@modelcontextprotocol/sdk/server/auth/middleware/bearerAuth.js";
import { getOAuthProtectedResourceMetadataUrl, mcpAuthRouter } from "@modelcontextprotocol/sdk/server/auth/router.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import { createHash, timingSafeEqual } from "node:crypto";
import { URL } from "node:url";
import type { SeerStoneOauthConfig } from "../server-config.js";
import { createRedisOAuthProvider } from "./redis-oauth-provider.js";

type BearerVerifierOptions = {
  token: string;
};

function safeEquals(expected: string, actual: string): boolean {
  const expectedDigest = createHash("sha256").update(expected).digest();
  const actualDigest = createHash("sha256").update(actual).digest();

  return timingSafeEqual(expectedDigest, actualDigest);
}

export function createMcpBearerVerifier({ token }: BearerVerifierOptions) {
  return {
    async verifyAccessToken(bearerToken: string): Promise<AuthInfo> {
      if (!safeEquals(token, bearerToken)) {
        throw new Error("Invalid bearer token");
      }

      return {
        token: bearerToken,
        clientId: "seer-stone-static",
        scopes: ["mcp:tools"],
        expiresAt: Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000)
      };
    }
  };
}

export function createMcpOAuthMiddleware(token: string) {
  return requireBearerAuth({
    verifier: createMcpBearerVerifier({ token }),
    requiredScopes: []
  });
}

export function createMcpOAuthMetadataMiddleware(config: SeerStoneOauthConfig) {
  const provider = createRedisOAuthProvider(config.redisUrl, {
    accessTokenTtlSec: config.accessTokenTtlSec,
    refreshTokenTtlSec: config.refreshTokenTtlSec,
    authCodeTtlSec: config.authCodeTtlSec,
    staticClientId: config.staticClientId,
    staticClientSecret: config.staticClientSecret
  });

  const oauthMetadataServerUrl = new URL("/mcp", config.publicBaseUrl);
  const oauthRouter = mcpAuthRouter({
    provider,
    issuerUrl: config.publicBaseUrl,
    baseUrl: config.publicBaseUrl,
    resourceServerUrl: oauthMetadataServerUrl,
    scopesSupported: ["mcp:tools"],
    resourceName: "seer-stone MCP",
  });
  const authMiddleware = requireBearerAuth({
    verifier: provider,
    requiredScopes: [],
    resourceMetadataUrl: getOAuthProtectedResourceMetadataUrl(oauthMetadataServerUrl),
  });

  return {
    provider,
    oauth: oauthRouter,
    requireBearer: authMiddleware,
  };
}
