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
        "Twenty-three tools from Poolproof (https://poolproof.ru): fifteen DeFi, Solana, EVM, and live cross-venue " +
        "market/risk checks (pump.fun launches feed, batch deployer reputation, Base/EVM token security, 24/7 Hyperliquid " +
        "HIP-3 RWA/equities, 6-venue perp funding spreads, 1m Hyperliquid L2 microstructure, and multi-chain DeFi " +
        "liquidation volume) plus eight open-web, domain, developer, and public-source utilities (read, domain_intel, " +
        "http_check, github_repo, arxiv, tg_channel, sec_filing, pkg_audit). Facts and flags only, never advice. " +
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
