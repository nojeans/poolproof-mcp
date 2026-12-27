import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { PoolproofClient } from "./client.mjs";
import { loadConfig } from "./config.mjs";

export const PACKAGE_NAME = "poolproof-mcp";
export const PACKAGE_VERSION = "1.0.0";

export function createPoolproofServer(config = loadConfig()) {
  const client = new PoolproofClient(config);
  const server = new Server(
    {
      name: PACKAGE_NAME,
      version: PACKAGE_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
      instructions:
        "Nineteen tools from Poolproof (https://poolproof.ru): eleven DeFi, Solana, and EVM verification checks " +
        "(including a live pump.fun launches feed, batch deployer reputation check, and Base/EVM token security) " +
        "plus eight open-web, domain, developer, and public-source utilities (read, domain_intel, http_check, " +
        "github_repo, arxiv, tg_channel, sec_filing, pkg_audit). Facts and flags only, never advice. " +
        "No CAPTCHA, anti-bot, or paywall bypassing.",
    }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = await client.listTools();
    return { tools };
  });

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    return client.callTool(name, args);
  });

  return { server, client, config };
}

export { loadConfig } from "./config.mjs";
export { PoolproofClient } from "./client.mjs";
export { SpendGuard } from "./x402.mjs";
