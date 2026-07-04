import { createSeerStoneHttpApp } from "./http-server.js";
import { loadSeerStoneServerConfig } from "./server-config.js";

const config = loadSeerStoneServerConfig();

const app = createSeerStoneHttpApp(config);
app.listen(config.port, config.bindHost, () => {
  console.log(`seer-stone listening on http://${config.bindHost}:${config.port}`);
  console.log(`MCP resource: ${new URL("/mcp", config.publicBaseUrl).href}`);
  if (!config.zhihuApiKey) {
    console.warn("ZHIHU_API_KEY is not set; Zhihu tools are disabled.");
  }
});
