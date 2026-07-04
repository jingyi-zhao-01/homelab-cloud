import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createClient, type RedisClientType } from "redis";
import { InvalidGrantError, InvalidScopeError } from "@modelcontextprotocol/sdk/server/auth/errors.js";
import type { AuthInfo } from "@modelcontextprotocol/sdk/server/auth/types.js";
import type {
  AuthorizationParams,
  OAuthServerProvider
} from "@modelcontextprotocol/sdk/server/auth/provider.js";
import type { OAuthClientInformationFull, OAuthTokenRevocationRequest, OAuthTokens } from "@modelcontextprotocol/sdk/shared/auth.js";
import type { OAuthRegisteredClientsStore } from "@modelcontextprotocol/sdk/server/auth/clients.js";
import type { Response } from "express";

type TokenPairOptions = {
  accessTokenTtlSec?: number;
  refreshTokenTtlSec?: number;
  authCodeTtlSec?: number;
  staticClientId?: string;
  staticClientSecret?: string;
};

type CodeRecord = {
  type: "code";
  clientId: string;
  codeChallenge: string;
  scopes: string[];
  redirectUri: string;
  userId: string;
  resource?: string;
  expiresAt: number;
};

type AccessTokenRecord = {
  type: "access";
  token: string;
  clientId: string;
  userId: string;
  scopes: string[];
  resource?: string;
  expiresAt: number;
};

type RefreshTokenRecord = {
  type: "refresh";
  token: string;
  clientId: string;
  userId: string;
  scopes: string[];
  resource?: string;
  expiresAt: number;
};

type OAuthRecord = CodeRecord | AccessTokenRecord | RefreshTokenRecord;

type TokenPair = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: number;
  refreshTokenExpiresAt: number;
  scopes: string[];
  resource?: string;
  clientId: string;
};

const DEFAULT_ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60; // 1 day
const DEFAULT_REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 1 week
const DEFAULT_AUTH_CODE_TTL_SECONDS = 5 * 60; // 5 minutes
const CLIENT_PREFIX = "seer-stone:oauth:client";
const CODE_PREFIX = "seer-stone:oauth:code";
const ACCESS_TOKEN_PREFIX = "seer-stone:oauth:access";
const REFRESH_TOKEN_PREFIX = "seer-stone:oauth:refresh";
const DEFAULT_SCOPE = ["mcp:tools"];
const DEFAULT_USER_ID = "seer-stone-personal-user";
const DEFAULT_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

export function buildRegisteredClient(
  client: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">,
  now: number,
  clientId = randomUUID(),
) {
  const usesClientSecret = client.token_endpoint_auth_method !== "none";

  return {
    ...client,
    client_id: clientId,
    client_id_issued_at: now,
    ...(usesClientSecret
      ? {
          client_secret: randomBytes(24).toString("hex"),
          client_secret_expires_at: now + DEFAULT_TTL_SEC,
        }
      : {}),
  } satisfies OAuthClientInformationFull;
}

class RedisJsonStore {
  #client: RedisClientType;
  #init: Promise<void>;

  constructor(redisUrl: string) {
    this.#client = createClient({ url: redisUrl });
    this.#init = this.#client.connect().then(() => undefined);
  }

  async get<T>(key: string): Promise<T | null> {
    await this.#init;
    const raw = await this.#client.get(key);
    if (!raw) {
      return null;
    }

    try {
      return JSON.parse(raw) as T;
    } catch {
      await this.del(key);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    await this.#init;
    if (ttlSeconds > 0) {
      await this.#client.set(key, JSON.stringify(value), {
        EX: Math.min(ttlSeconds, DEFAULT_TTL_SEC),
      });
      return;
    }

    await this.#client.del(key);
  }

  async del(key: string): Promise<void> {
    await this.#init;
    await this.#client.del(key);
  }

  async close() {
    await this.#init;
    await this.#client.quit();
  }
}

class SeerStoneClientsStore implements OAuthRegisteredClientsStore {
  #store: RedisJsonStore;

  constructor(store: RedisJsonStore, staticClient?: { id: string; secret: string }) {
    this.#store = store;
    if (staticClient) {
      void this.upsertStaticClient(staticClient.id, staticClient.secret);
    }
  }

  async getClient(clientId: string): Promise<OAuthClientInformationFull | undefined> {
    const key = `${CLIENT_PREFIX}:${clientId}`;
    const client = await this.#store.get<OAuthClientInformationFull>(key);

    return client ?? undefined;
  }

  async registerClient(client: Omit<OAuthClientInformationFull, "client_id" | "client_id_issued_at">) {
    const now = Math.floor(Date.now() / 1000);
    const normalized = buildRegisteredClient(client, now);

    await this.#store.set(`${CLIENT_PREFIX}:${normalized.client_id}`, normalized, DEFAULT_TTL_SEC);
    return normalized;
  }

  private async upsertStaticClient(clientId: string, clientSecret: string) {
    const now = Math.floor(Date.now() / 1000);
    const existing = await this.getClient(clientId);
    if (existing) {
      return existing;
    }

    const client: OAuthClientInformationFull = {
      client_id: clientId,
      client_secret: clientSecret,
      client_id_issued_at: now,
      client_secret_expires_at: now + DEFAULT_TTL_SEC,
      redirect_uris: ["http://127.0.0.1/callback", "http://localhost/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_post",
      scope: "mcp:tools",
    };

    await this.#store.set(`${CLIENT_PREFIX}:${clientId}`, client, DEFAULT_TTL_SEC);
  }
}

export class RedisOAuthProvider implements OAuthServerProvider {
  #store: RedisJsonStore;
  #clientsStore: SeerStoneClientsStore;
  #accessTokenTtlSec: number;
  #refreshTokenTtlSec: number;
  #authCodeTtlSec: number;

  constructor(redisUrl: string, options: TokenPairOptions = {}) {
    this.#store = new RedisJsonStore(redisUrl);
    this.#accessTokenTtlSec = options.accessTokenTtlSec ?? DEFAULT_ACCESS_TOKEN_TTL_SECONDS;
    this.#refreshTokenTtlSec = options.refreshTokenTtlSec ?? DEFAULT_REFRESH_TOKEN_TTL_SECONDS;
    this.#authCodeTtlSec = options.authCodeTtlSec ?? DEFAULT_AUTH_CODE_TTL_SECONDS;
    this.#clientsStore = new SeerStoneClientsStore(
      this.#store,
      options.staticClientId && options.staticClientSecret
        ? {
            id: options.staticClientId,
            secret: options.staticClientSecret,
          }
        : undefined
    );
  }

  get clientsStore(): OAuthRegisteredClientsStore {
    return this.#clientsStore;
  }

  async authorize(client: OAuthClientInformationFull, params: AuthorizationParams, res: Response): Promise<void> {
    const code = randomUUID();
    const redirectUri = params.redirectUri;
    const codeRecord: CodeRecord = {
      type: "code",
      clientId: client.client_id,
      codeChallenge: params.codeChallenge,
      scopes: params.scopes?.length ? params.scopes : DEFAULT_SCOPE,
      redirectUri,
      resource: params.resource?.toString(),
      userId: DEFAULT_USER_ID,
      expiresAt: this.secondsNow() + this.#authCodeTtlSec,
    };
    await this.#store.set(`${CODE_PREFIX}:${code}`, codeRecord, this.#authCodeTtlSec);

    const redirectUrl = new URL(redirectUri);
    redirectUrl.searchParams.set("code", code);
    if (params.state !== undefined) {
      redirectUrl.searchParams.set("state", params.state);
    }

    res.redirect(302, redirectUrl.toString());
  }

  async challengeForAuthorizationCode(_client: OAuthClientInformationFull, authorizationCode: string): Promise<string> {
    const record = await this.loadCode(authorizationCode);
    return record.codeChallenge;
  }

  async exchangeAuthorizationCode(
    _client: OAuthClientInformationFull,
    authorizationCode: string,
    _codeVerifier?: string,
    _redirectUri?: string,
    resource?: URL
  ): Promise<OAuthTokens> {
    const codeRecord = await this.loadCode(authorizationCode);
    if (codeRecord.redirectUri && _redirectUri !== undefined) {
      // no strict redirect URI check in demo mode; keep best effort
      if (codeRecord.redirectUri !== _redirectUri) {
        throw new InvalidGrantError("Redirect URI mismatch");
      }
    }
    if (codeRecord.resource && resource && codeRecord.resource !== resource.toString()) {
      throw new InvalidGrantError("Resource mismatch");
    }

    const tokens = await this.issueTokenPair(codeRecord.clientId, codeRecord.scopes, codeRecord.resource);
    await this.#store.del(`${CODE_PREFIX}:${authorizationCode}`);

    return {
      access_token: tokens.accessToken,
      token_type: "bearer",
      expires_in: this.#accessTokenTtlSec,
      scope: tokens.scopes.join(" "),
      refresh_token: tokens.refreshToken,
    };
  }

  async exchangeRefreshToken(
    client: OAuthClientInformationFull,
    refreshToken: string,
    scopes?: string[],
    resource?: URL
  ): Promise<OAuthTokens> {
    const refreshRecord = await this.loadRefreshToken(refreshToken);
    if (refreshRecord.clientId !== client.client_id) {
      throw new InvalidGrantError("Refresh token is not bound to this client");
    }
    if (resource && refreshRecord.resource && refreshRecord.resource !== resource.toString()) {
      throw new InvalidGrantError("Resource mismatch");
    }

    const nextScopes = scopes ?? refreshRecord.scopes;
    const invalidScopes = nextScopes.filter(scope => !refreshRecord.scopes.includes(scope));
    if (invalidScopes.length > 0) {
      throw new InvalidScopeError(`Invalid scope requested: ${invalidScopes.join(",")}`);
    }

    await this.revokeToken(client, {
      token: refreshToken,
      token_type_hint: "refresh_token"
    });

    const tokens = await this.issueTokenPair(
      client.client_id,
      nextScopes,
      resource ? resource.toString() : refreshRecord.resource
    );

    return {
      access_token: tokens.accessToken,
      token_type: "bearer",
      expires_in: this.#accessTokenTtlSec,
      scope: tokens.scopes.join(" "),
      refresh_token: tokens.refreshToken,
    };
  }

  async verifyAccessToken(token: string): Promise<AuthInfo> {
    const tokenRecord = await this.loadAccessToken(token);

    return {
      token,
      clientId: tokenRecord.clientId,
      scopes: tokenRecord.scopes,
      expiresAt: tokenRecord.expiresAt,
      resource: tokenRecord.resource ? new URL(tokenRecord.resource) : undefined,
    };
  }

  async revokeToken(_client: OAuthClientInformationFull, request: OAuthTokenRevocationRequest): Promise<void> {
    if (await this.hasAccessToken(request.token)) {
      await this.#store.del(`${ACCESS_TOKEN_PREFIX}:${request.token}`);
      return;
    }

    if (await this.hasRefreshToken(request.token)) {
      await this.#store.del(`${REFRESH_TOKEN_PREFIX}:${request.token}`);
    }
  }

  async close() {
    await this.#store.close();
  }

  async #issueTokenPair(
    clientId: string,
    scopes: string[],
    resource?: string
  ): Promise<TokenPair> {
    const now = this.secondsNow();
    const access = this.newToken();
    const refresh = this.newToken();

    const accessRecord: AccessTokenRecord = {
      type: "access",
      token: access,
      clientId,
      userId: DEFAULT_USER_ID,
      scopes,
      resource,
      expiresAt: now + this.#accessTokenTtlSec,
    };
    const refreshRecord: RefreshTokenRecord = {
      type: "refresh",
      token: refresh,
      clientId,
      userId: DEFAULT_USER_ID,
      scopes,
      resource,
      expiresAt: now + this.#refreshTokenTtlSec,
    };

    await this.#store.set(`${ACCESS_TOKEN_PREFIX}:${access}`, accessRecord, this.#accessTokenTtlSec);
    await this.#store.set(`${REFRESH_TOKEN_PREFIX}:${refresh}`, refreshRecord, this.#refreshTokenTtlSec);

    return {
      accessToken: access,
      refreshToken: refresh,
      accessTokenExpiresAt: accessRecord.expiresAt,
      refreshTokenExpiresAt: refreshRecord.expiresAt,
      scopes,
      resource,
      clientId
    };
  }

  async issueTokenPair(
    clientId: string,
    scopes: string[],
    resource?: string
  ): Promise<TokenPair> {
    return this.#issueTokenPair(clientId, scopes, resource);
  }

  async #readRecord<T extends OAuthRecord>(prefix: string, key: string, type: OAuthRecord["type"]): Promise<T> {
    const record = await this.#store.get<T>(`${prefix}:${key}`);
    if (!record) {
      throw new InvalidGrantError(`Unknown ${type} token`);
    }

    if (record.expiresAt <= this.secondsNow()) {
      await this.#store.del(`${prefix}:${key}`);
      throw new InvalidGrantError(`${type} token has expired`);
    }

    return record;
  }

  async loadCode(code: string): Promise<CodeRecord> {
    return this.#readRecord<CodeRecord>(CODE_PREFIX, code, "code");
  }

  async loadAccessToken(token: string): Promise<AccessTokenRecord> {
    const record = await this.#readRecord<AccessTokenRecord>(ACCESS_TOKEN_PREFIX, token, "access");
    return record;
  }

  async loadRefreshToken(token: string): Promise<RefreshTokenRecord> {
    return this.#readRecord<RefreshTokenRecord>(REFRESH_TOKEN_PREFIX, token, "refresh");
  }

  async hasAccessToken(token: string): Promise<boolean> {
    const record = await this.#store.get<AccessTokenRecord>(`${ACCESS_TOKEN_PREFIX}:${token}`);
    if (!record) {
      return false;
    }
    if (record.expiresAt <= this.secondsNow()) {
      await this.#store.del(`${ACCESS_TOKEN_PREFIX}:${token}`);
      return false;
    }
    return true;
  }

  async hasRefreshToken(token: string): Promise<boolean> {
    const record = await this.#store.get<RefreshTokenRecord>(`${REFRESH_TOKEN_PREFIX}:${token}`);
    if (!record) {
      return false;
    }
    if (record.expiresAt <= this.secondsNow()) {
      await this.#store.del(`${REFRESH_TOKEN_PREFIX}:${token}`);
      return false;
    }
    return true;
  }

  secondsNow() {
    return Math.floor(Date.now() / 1000);
  }

  newToken() {
    return createHash("sha256").update(randomBytes(32)).digest("base64url");
  }

  // ponytail: skip strict resource checking and PKCE verification beyond what SDK already validates for now
}

export function createRedisOAuthProvider(redisUrl: string, options?: TokenPairOptions) {
  return new RedisOAuthProvider(redisUrl, options);
}
