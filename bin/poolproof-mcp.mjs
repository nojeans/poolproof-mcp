#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { PACKAGE_NAME, PACKAGE_VERSION, createPoolproofServer, loadConfig } from "../src/index.mjs";

const args = process.argv.slice(2);

if (args.includes("--version") || args.includes("-v")) {
  process.stdout.write(`${PACKAGE_VERSION}\n`);
  process.exit(0);
}

if (args.includes("--help") || args.includes("-h")) {
  process.stdout.write(
    `${PACKAGE_NAME} v${PACKAGE_VERSION} — MCP server for Poolproof (https://poolproof.ru)\n\n` +
      "Exposes all 23 Poolproof DeFi/Solana/EVM/market checks and open-web/domain/developer utilities over stdio,\n" +
      "with free tier first (3/h/IP) and seamless optional x402 v2 Base USDC auto-pay.\n\n" +
      "Environment variables:\n" +
      "  POOLPROOF_EVM_PRIVATE_KEY   Optional Base wallet private key (0x + 64 hex) for x402 auto-pay\n" +
      "  POOLPROOF_PAYMENT_MODE      auto (default) | paid | free\n" +
      "  POOLPROOF_MAX_PRICE_USDC    Max USDC per call (default: 0.025)\n" +
      "  POOLPROOF_MAX_SESSION_USDC  Max cumulative USDC per session (default: 0.50)\n" +
      "  POOLPROOF_ALLOWED_PAY_TO    Override allowed recipient (defaults to official Poolproof wallet)\n" +
      "  POOLPROOF_BASE_URL          Override API base URL (default: https://poolproof.ru)\n" +
      "  POOLPROOF_TIMEOUT_MS        Request timeout in ms (5000-120000, default: 30000)\n"
  );
  process.exit(0);
}

async function main() {
  const config = loadConfig(process.env);
  const { server } = createPoolproofServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`[${PACKAGE_NAME}] Fatal startup error: ${err?.message || "unknown error"}\n`);
  process.exit(1);
});
