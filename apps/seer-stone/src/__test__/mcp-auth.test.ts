import assert from "node:assert/strict";
import test from "node:test";

import { createMcpBearerVerifier } from "../auth/mcp-oauth.js";

test("stable bearer verifier accepts configured token", async () => {
  const verifier = createMcpBearerVerifier({ token: "stable-secret" });
  const authInfo = await verifier.verifyAccessToken("stable-secret");

  assert.equal(authInfo.clientId, "seer-stone-static");
  assert.equal(authInfo.scopes[0], "mcp:tools");
  assert.equal(typeof authInfo.expiresAt, "number");
  assert.ok(authInfo.expiresAt !== undefined);
  assert.equal(authInfo.expiresAt > Math.floor(Date.now() / 1000), true);
});

test("stable bearer verifier rejects invalid token", async () => {
  const verifier = createMcpBearerVerifier({ token: "stable-secret" });

  await assert.rejects(() => verifier.verifyAccessToken("wrong-token"));
});
