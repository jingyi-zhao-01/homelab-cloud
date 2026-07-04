import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Express } from "express";

import { createMcpOAuthMiddleware, createMcpOAuthMetadataMiddleware } from "./auth/mcp-oauth.js";
import type { SeerStoneServerConfig } from "./server-config.js";
import { createMcpServer } from "./mcp-server.js";

export function createSeerStoneHttpApp(config: SeerStoneServerConfig): Express {
  const app = createMcpExpressApp({ host: config.bindHost });
  app.set("trust proxy", true);

  let authMiddleware = createMcpOAuthMiddleware(config.seerStoneBearerToken ?? "");
  if (config.seerStoneAuthMode === "oauth" && config.seerStoneOauth) {
    const oauthBundle = createMcpOAuthMetadataMiddleware(config.seerStoneOauth);
    app.use(oauthBundle.oauth);
    authMiddleware = oauthBundle.requireBearer;
  }

  app.get("/healthz", (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.post("/mcp", authMiddleware, async (req, res) => {
    try {
      const server = await createMcpServer({ zhihuApiKey: config.zhihuApiKey });
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined
      });

      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);

      res.on("close", () => {
        void transport.close();
        void server.close();
      });
    } catch (error) {
      console.error("Failed to handle MCP request", error);
      if (!res.headersSent) {
        res.status(500).json({
          jsonrpc: "2.0",
          error: {
            code: -32603,
            message: "Internal server error"
          },
          id: null
        });
      }
    }
  });

  for (const method of ["get", "delete"] as const) {
    app[method]("/mcp", authMiddleware, (_req, res) => {
      res.status(405).json({
        jsonrpc: "2.0",
        error: {
          code: -32000,
          message: "Method not allowed."
        },
        id: null
      });
    });
  }

  return app;
}
