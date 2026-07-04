import { randomUUID } from "node:crypto";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";

import { archMcpBridge } from "./arch-mcp.js";
import { localMcpSchema, resolveMcpInputSchema } from "./mcp-schema.js";
import {
  buildHostFilter,
  extractZhihuHotListItems,
  extractZhihuSearchItems,
  inferQueryFromUrl,
  isZhihuHost,
  parseSharedUrl,
  zhihuGetJson
} from "./zhihu.js";

type SeerStoneMcpContext = {
  zhihuApiKey?: string;
};

function getShortText(value: string, limit = 220): string {
  const compact = value.replace(/\s+/g, " ").trim();
  return compact.length <= limit ? compact : `${compact.slice(0, limit - 1)}...`;
}

export async function createMcpServer(context: SeerStoneMcpContext): Promise<McpServer> {
  const server = new McpServer(
    {
      name: "seer-stone",
      version: "0.2.0"
    },
    {
      capabilities: {
        tools: {}
      }
    }
  );

  const localToolNames = new Set<string>(["hello_world"]);
  server.registerTool(
    "hello_world",
    {
      title: "Hello World",
      description: "Return a simple greeting so ChatGPT can verify tool discovery and execution.",
      inputSchema: resolveMcpInputSchema(localMcpSchema({
        name: z.string().trim().min(1).max(80).optional()
      }))
    },
    async ({ name }) => {
      const target = name ?? "world";

      return {
        content: [{ type: "text", text: `Hello, ${target}!` }],
        structuredContent: {
          greeting: `Hello, ${target}!`,
          requestId: randomUUID()
        }
      };
    }
  );

  if (context.zhihuApiKey) {
    const zhihuApiKey = context.zhihuApiKey;

    localToolNames.add("zhihu_search");
    server.registerTool(
      "zhihu_search",
      {
        title: "Zhihu Search",
        description: "Search content inside Zhihu.",
        inputSchema: resolveMcpInputSchema(localMcpSchema({
          query: z.string().trim().min(2).max(100),
          count: z.number().int().min(1).max(10).optional()
        }))
      },
      async ({ query, count }) => {
        const response = await zhihuGetJson(
          "/api/v1/content/zhihu_search",
          {
            Query: query,
            Count: count
          },
          zhihuApiKey
        );

        const items = extractZhihuSearchItems(response);
        const text = items.length === 0
          ? `No Zhihu results for "${query}".`
          : [
              `Zhihu results for "${query}":`,
              ...items.map((item, index) =>
                `${index + 1}. ${item.title} [${item.contentType}] by ${item.authorName} (${item.voteUpCount} votes)\n${item.url}\n${getShortText(item.contentText)}`
              )
            ].join("\n\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: {
            query,
            count: items.length,
            items
          }
        };
      }
    );

    localToolNames.add("zhihu_global_search");
    server.registerTool(
      "zhihu_global_search",
      {
        title: "Zhihu Global Search",
        description: "Search the web through Zhihu's global search API.",
        inputSchema: resolveMcpInputSchema(localMcpSchema({
          query: z.string().trim().min(2).max(100),
          count: z.number().int().min(1).max(20).optional(),
          filter: z.string().trim().min(1).max(300).optional(),
          search_db: z.enum(["all", "realtime", "static"]).optional()
        }))
      },
      async ({ query, count, filter, search_db }) => {
        const response = await zhihuGetJson(
          "/api/v1/content/global_search",
          {
            Query: query,
            Count: count,
            Filter: filter,
            SearchDB: search_db
          },
          zhihuApiKey
        );

        const items = extractZhihuSearchItems(response);
        const text = items.length === 0
          ? `No global results for "${query}".`
          : [
              `Global results for "${query}":`,
              ...items.map((item, index) =>
                `${index + 1}. ${item.title} [${item.contentType}] by ${item.authorName}\n${item.url}\n${getShortText(item.contentText)}`
              )
            ].join("\n\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: {
            query,
            count: items.length,
            items
          }
        };
      }
    );

    localToolNames.add("zhihu_hot_list");
    server.registerTool(
      "zhihu_hot_list",
      {
        title: "Zhihu Hot List",
        description: "Get the current Zhihu hot list.",
        inputSchema: resolveMcpInputSchema(localMcpSchema({
          limit: z.number().int().min(1).max(30).optional()
        }))
      },
      async ({ limit }) => {
        const response = await zhihuGetJson(
          "/api/v1/content/hot_list",
          {
            Limit: limit
          },
          zhihuApiKey
        );

        const items = extractZhihuHotListItems(response);
        const text = items.length === 0
          ? "Zhihu hot list is empty."
          : [
              "Current Zhihu hot list:",
              ...items.map((item, index) =>
                `${index + 1}. ${item.title}\n${item.url}\n${getShortText(item.summary || "No summary.")}`
              )
            ].join("\n\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: {
            count: items.length,
            items
          }
        };
      }
    );

    localToolNames.add("zhihu_url_search");
    server.registerTool(
      "zhihu_url_search",
      {
        title: "Zhihu URL Search",
        description: "Search around a shared URL by inferring keywords and host constraints.",
        inputSchema: resolveMcpInputSchema(localMcpSchema({
          url: z.string().url(),
          count: z.number().int().min(1).max(10).optional()
        }))
      },
      async ({ url, count }) => {
        const parsedUrl = parseSharedUrl(url);
        const inferredQuery = inferQueryFromUrl(parsedUrl);
        const hostFilter = buildHostFilter(parsedUrl.hostname);

        if (isZhihuHost(parsedUrl.hostname)) {
          const response = await zhihuGetJson(
            "/api/v1/content/zhihu_search",
            {
              Query: inferredQuery,
              Count: count
            },
            zhihuApiKey
          );

          const items = extractZhihuSearchItems(response);
          const text = items.length === 0
            ? `No Zhihu results inferred from ${parsedUrl.href}.`
            : [
                `Zhihu URL search for ${parsedUrl.href}`,
                `Inferred query: ${inferredQuery}`,
                ...items.map((item, index) =>
                  `${index + 1}. ${item.title} [${item.contentType}] by ${item.authorName}\n${item.url}\n${getShortText(item.contentText)}`
                )
              ].join("\n\n");

          return {
            content: [{ type: "text", text }],
            structuredContent: {
              url: parsedUrl.href,
              mode: "zhihu_search",
              inferredQuery,
              count: items.length,
              items
            }
          };
        }

        const response = await zhihuGetJson(
          "/api/v1/content/global_search",
          {
            Query: inferredQuery,
            Count: count,
            Filter: hostFilter,
            SearchDB: "all"
          },
          zhihuApiKey
        );

        const items = extractZhihuSearchItems(response);
        const text = items.length === 0
          ? `No global results inferred from ${parsedUrl.href}.`
          : [
              `URL search for ${parsedUrl.href}`,
              `Inferred query: ${inferredQuery}`,
              `Host filter: ${parsedUrl.hostname}`,
              ...items.map((item, index) =>
                `${index + 1}. ${item.title} [${item.contentType}] by ${item.authorName}\n${item.url}\n${getShortText(item.contentText)}`
              )
            ].join("\n\n");

        return {
          content: [{ type: "text", text }],
          structuredContent: {
            url: parsedUrl.href,
            mode: "global_search",
            inferredQuery,
            hostFilter,
            count: items.length,
            items
          }
        };
      }
    );
  }

  const proxiedArchTools = await archMcpBridge.listTools(localToolNames);
  for (const tool of proxiedArchTools) {
    server.registerTool(
      tool.localName,
      {
        title: tool.title,
        description: tool.description ? `${tool.description} (proxied from arch-mcp)` : "Proxied from arch-mcp.",
        inputSchema: resolveMcpInputSchema(tool.schema)
      },
      (async (args: Record<string, unknown>) =>
        archMcpBridge.callTool(tool.remoteName, args)) as never
    );
  }

  return server;
}
