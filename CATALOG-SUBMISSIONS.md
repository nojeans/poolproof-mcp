# Poolproof Catalog Submission Checklist

All copy-paste metadata for listing Poolproof (`https://poolproof.ru`, `https://github.com/nojeans/poolproof-mcp`) across MCP and x402 catalogs.

- **Name:** `Poolproof` / `poolproof-mcp`
- **Website:** `https://poolproof.ru`
- **Repository:** `https://github.com/nojeans/poolproof-mcp`
- **Remote MCP (Streamable HTTP):** `https://poolproof.ru/mcp`
- **OpenAPI 3.1:** `https://poolproof.ru/openapi.json`
- **x402 Discovery:** `https://poolproof.ru/.well-known/x402`
- **Tagline:** 16 machine-payable DeFi/Solana verification checks and open-web/domain utilities (`$0.003–$0.020` Base USDC via x402, free tier `3/h/IP`, no API keys).
- **Tags:** `mcp`, `x402`, `defi`, `solana`, `base`, `usdc`, `reader`, `markdown`, `pdf`, `dns`, `rdap`, `ssl`, `github`, `arxiv`, `telegram`, `agent-tools`

---

## 1. Coinbase x402 Bazaar — LIVE (`16/16`)
- Indexed via Coinbase CDP Facilitator across all 16 endpoints with x402 v2 Bazaar discovery schemas and per-endpoint tags.

## 2. Official MCP Registry (`registry.modelcontextprotocol.io`)
- `server.json` is included in the repo root (`io.github.nojeans/poolproof-mcp`).
- Prerequisite: publish `poolproof-mcp` to npm (`npm login && npm publish`).
- Publish command (GitHub OAuth namespace `io.github.nojeans/*`):
  ```bash
  mcp-publisher login github
  mcp-publisher publish server.json
  ```
- Domain verification endpoint `https://poolproof.ru/.well-known/mcp-registry-auth` is already live if publishing under `ru.poolproof/*`.

## 3. Smithery (`https://smithery.ai/new`)
- `smithery.yaml` is included in the repo root.
- Connect GitHub repository `https://github.com/nojeans/poolproof-mcp` (or register remote Streamable HTTP URL `https://poolproof.ru/mcp`).

## 4. MCP Market / `mcp.so`
- Submit `https://github.com/nojeans/poolproof-mcp` (stdio via `npx -y github:nojeans/poolproof-mcp`) and remote URL `https://poolproof.ru/mcp`.
- Highlight: 16 tools, no API key required, free tier `3/h/IP`, seamless x402 Base USDC auto-pay.

## 5. PayAPI Market / Agentic Market (x402 directories)
- Submit `https://poolproof.ru/.well-known/x402` and `https://poolproof.ru/openapi.json` (Base USDC, `eip155:8453`).
- Key highlight categories:
  - Web & Agent Utilities: `/v1/read` (`$0.004`), `/v1/domain-intel` (`$0.004`), `/v1/http-check` (`$0.003`), `/v1/github-repo` (`$0.004`), `/v1/arxiv` (`$0.003`), `/v1/tg-channel` (`$0.004`).
  - DeFi & Solana Intelligence: `/v1/deployer-batch` (`$0.015`, GET 50 / POST 100), `/v1/launches` (`$0.008`), `/v1/safety` (`$0.008`), `/v1/exit-cost` (`$0.010`), `/v1/stable` (`$0.010`), `/v1/known` (`$0.020`).
