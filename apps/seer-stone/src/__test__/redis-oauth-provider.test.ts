import assert from "node:assert/strict";
import test from "node:test";

import { buildRegisteredClient } from "../auth/redis-oauth-provider.js";

test("buildRegisteredClient omits client_secret for public clients", () => {
  const client = buildRegisteredClient(
    {
      client_name: "ChatGPT",
      redirect_uris: ["https://chatgpt.com/connector/oauth/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "mcp:tools",
    },
    1_783_175_349,
    "11111111-1111-1111-1111-111111111111",
  );

  assert.equal(client.client_id, "11111111-1111-1111-1111-111111111111");
  assert.equal(client.token_endpoint_auth_method, "none");
  assert.equal("client_secret" in client, false);
  assert.equal("client_secret_expires_at" in client, false);
});

test("buildRegisteredClient keeps client_secret for confidential clients", () => {
  const client = buildRegisteredClient(
    {
      client_name: "confidential",
      redirect_uris: ["https://example.com/callback"],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "client_secret_post",
      scope: "mcp:tools",
    },
    1_783_175_349,
    "22222222-2222-2222-2222-222222222222",
  );

  assert.equal(client.client_id, "22222222-2222-2222-2222-222222222222");
  assert.equal(client.token_endpoint_auth_method, "client_secret_post");
  assert.ok(client.client_secret);
  assert.equal(typeof client.client_secret, "string");
  assert.equal(client.client_secret.length > 0, true);
  assert.equal(client.client_secret_expires_at, 1_783_175_349 + 30 * 24 * 60 * 60);
});
