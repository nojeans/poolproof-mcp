# poolproof-mcp

[![npm version](https://img.shields.io/npm/v/poolproof-mcp)](https://www.npmjs.com/package/poolproof-mcp)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node >=20](https://img.shields.io/badge/node-%3E%3D20-339933.svg)](package.json)
[![MCP](https://img.shields.io/badge/MCP-23%20tools-6b5ce7)](https://poolproof.ru/mcp)
[![x402 v2](https://img.shields.io/badge/x402-v2%20Base%20USDC-0052ff)](https://poolproof.ru/.well-known/x402.json)
[![M8ven Score](https://m8ven.ai/badge/mcp/nojeans-poolproof-mcp-zfssgw?v=9b709c1efb54423c1dda2838dca26e27)](https://m8ven.ai/mcp/nojeans-poolproof-mcp-zfssgw?s=readme)
[![Glama MCP](https://glama.ai/mcp/servers/nojeans/poolproof-mcp/badges/score.svg)](https://glama.ai/mcp/servers/nojeans/poolproof-mcp)

Model Context Protocol (MCP) server for [Poolproof](https://poolproof.ru) — **23 machine-payable tools** combining DeFi/Solana/EVM verification checks, live cross-venue market/risk feeds (Hyperliquid HIP-3 RWA/equities, 6-venue perp spreads, 1m Hyperliquid L2 orderbook depth & slippage, multi-chain DeFi liquidations across 64 lending markets / 23 chains), and open-web, domain, developer, and public-source utilities for autonomous AI agents.

**No accounts, no API keys, no monthly subscriptions.** Try any tool on the free tier (`3 calls/hour/IP`), or pass an optional Base USDC wallet key to let `poolproof-mcp` automatically settle `$0.003–$0.020` micro-payments over **x402 v2** when the free tier limit is reached. Checks returning `ok: false` are never settled.

> **Facts only, never advice.** Open public sources only — Poolproof **never** bypasses CAPTCHAs, anti-bot challenges (Cloudflare/Turnstile/DataDome), or paywalls. Blocked pages return an honest `BLOCKED_OR_CHALLENGE` flag.

---

## Live Telegram Radar & Mini App

Prefer live market alerts or interactive chat lookups alongside the MCP server?

- **Public Alert Channel (Unofficial):** [@hip3_edge_alerts](https://t.me/hip3_edge_alerts) — 24/7 Hyperliquid HIP-3 stock & gold perps while NYSE is closed, 6-DEX funding arb (basis, fees & hours to BE), HL L2 10bp depth & $25k slip, plus daily digest.
- **Interactive Bot:** [@hip3_edge_bot](https://t.me/hip3_edge_bot) — on-demand `/ticker`, `/hip3`, `/spread`, `/carry`, `/book`, `/liqs`, `/track`, `/xray`, `/alerts` + free group installation (admin opt-in `/autoxray`).
- **Telegram Mini App / Web Terminal:** [poolproof.ru/tg-app](https://poolproof.ru/tg-app)
- **Public Signal Log & NYSE Open Check:** [poolproof.ru/track](https://poolproof.ru/track)

> Unofficial · Facts & flags only · Not investment advice.

---

## Quick Start

### Option 1: One-line `stdio` MCP proxy (free tier + optional x402 auto-pay)

From npm:

```bash
npx -y poolproof-mcp
```

Or directly from GitHub:

```bash
npx -y github:nojeans/poolproof-mcp
```

### Option 2: Direct remote Streamable HTTP MCP (free tier only, zero install)

```text
https://poolproof.ru/mcp
```

### Option 3: Browse & test online on Glama

See the [Glama MCP server listing](https://glama.ai/mcp/servers/nojeans/poolproof-mcp) to browse all 23 tools, check the quality score, and test endpoints online with [MCP Inspector](https://glama.ai/mcp/inspector) before installing.

---

## Client Configuration

### Claude Desktop / Cursor (`mcpServers`)

```json
{
  "mcpServers": {
    "poolproof": {
      "command": "npx",
      "args": ["-y", "poolproof-mcp"],
      "env": {
        "POOLPROOF_PAYMENT_MODE": "auto",
        "POOLPROOF_MAX_PRICE_USDC": "0.025",
        "POOLPROOF_MAX_SESSION_USDC": "0.50"
      }
    }
  }
}
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "poolproof": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "poolproof-mcp"]
    }
  }
}
```

### Windsurf (`~/.codeium/windsurf/mcp_config.json`) & Cline

```json
{
  "mcpServers": {
    "poolproof": {
      "command": "npx",
      "args": ["-y", "poolproof-mcp"]
    }
  }
}
```

### Codex CLI

```bash
codex mcp add poolproof -- npx -y poolproof-mcp
```

### Claude Code

```bash
claude mcp add poolproof -- npx -y poolproof-mcp
```

Or direct HTTP:

```bash
claude mcp add --transport http poolproof https://poolproof.ru/mcp
```

### Enabling x402 v2 Base USDC auto-pay (optional)

Add a **dedicated low-balance Base wallet** to `env`:

```json
"POOLPROOF_EVM_PRIVATE_KEY": "0x..."
```

> **Security note:** Never put a main treasury wallet key in any MCP config. Use a dedicated hot wallet funded with only a small Base USDC balance (e.g. `$1–$5`). `poolproof-mcp` enforces hard per-call (`POOLPROOF_MAX_PRICE_USDC`), cumulative session (`POOLPROOF_MAX_SESSION_USDC`), chain (`eip155:8453`), USDC contract (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`), and recipient (`POOLPROOF_ALLOWED_PAY_TO`, pinned to Poolproof's official wallet by default) checks before signing any EIP-3009 authorization.

---

## Sample JSON Output

`perp_spreads({ max_basis_bps: 50, min_vol: 1000000, only_actionable: true, limit: 1 })`:

```json
{
  "ok": true,
  "pairs": [
    {
      "coin": "BTC",
      "short_venue": "hyperliquid",
      "long_venue": "lighter",
      "spread_apr_pct": 14.2,
      "px_basis_bps": 4.1,
      "asset_class": "crypto",
      "actionable": true
    }
  ],
  "flags": [],
  "verdict": "OK",
  "disclaimer": "Facts only. Not investment advice."
}
```

## Example Prompts

1. *"Check whether `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263` on Solana has revoked authorities, thin liquidity, or a serial deployer."*
2. *"Find actionable crypto perp funding spreads with at least $1M 24h volume per leg and basis under 50 bps."*
3. *"Show 24h DeFi liquidation totals, any large events >= $10k, and whether any venue recorded bad debt."*
4. *"Audit the domain `poolproof.ru` (DNS, SPF/DMARC, RDAP, TLS, ASN) and check its HTTP security headers."*
5. *"Look up Apple's last 5 SEC EDGAR filings and flag any 8-K, Form 4, NT late filing, or Item 4.02 restatement."*

---

## All 23 Tools

### Open-Web, Domain, Developer & Public-Source Utilities

| MCP Tool | HTTP Endpoint | Price (USDC) | Description |
|---|---|---:|---|
| `read` | `GET /v1/read` | `$0.004` | Open web page or PDF (up to 5 MB / 50 pages) → clean Markdown + metadata |
| `domain_intel` | `GET /v1/domain-intel` | `$0.004` | DNS (`A/AAAA/CNAME/MX/NS/TXT/CAA/SOA`), SPF/DMARC, IANA RDAP, TLS audit, IP/ASN |
| `http_check` | `GET /v1/http-check` | `$0.003` | HTTP status, redirect chain (per-hop latency/IP), TLS summary, security headers, passive tech/meta |
| `github_repo` | `GET /v1/github-repo` | `$0.004` | GitHub REST API metadata, license, latest releases, and README excerpt |
| `arxiv` | `GET /v1/arxiv` | `$0.003` | ArXiv Atom API paper lookup by ID or keyword search → JSON + Markdown digest |
| `tg_channel` | `GET /v1/tg-channel` | `$0.004` | Public Telegram channel info and newest posts (`t.me/s/` with `?before=` cursor) |
| `sec_filing` | `GET /v1/sec-filing` | `$0.004` | Official SEC EDGAR company filings (`10-K`, `10-Q`, `8-K`, Form 4, NT, Item 4.02) by ticker or CIK |
| `pkg_audit` | `GET /v1/pkg-audit` | `$0.003` | npm / PyPI package audit via official registries + OSV.dev CVE/GHSA advisories |

### DeFi, Market Feeds & Verification Checks

| MCP Tool | HTTP Endpoint | Price (USDC) | Description |
|---|---|---:|---|
| `hip3_rwa` | `GET /v1/hip3-rwa` | `$0.005` | 24/7 Hyperliquid HIP-3 RWA, equities, commodities & pre-IPO (OI, NYSE status, cross-DEX spreads) |
| `perp_spreads` | `GET /v1/perp-spreads` | `$0.005` | 6-venue perp funding & price basis spreads (`min_vol`, `min_oi`, `max_basis_bps`, `asset_class`, `only_actionable`) |
| `hl_microstructure` | `GET /v1/hl-microstructure` | `$0.004` | 1m Hyperliquid L2 orderbook (Top 12: spread, $25k slippage, OBI, CVD) + Coinbase spot basis |
| `defi_liquidations` | `GET /v1/defi-liquidations` | `$0.005` | 24h/7d DeFi liquidations, large events, and bad-debt flags across 64 lending markets / 23 chains |
| `chain` | `GET /v1/chain` | `$0.003` | Chain vitality: TVL trend over 1y / 6m / 90d / 30d |
| `pool` | `GET /v1/pool` | `$0.005` | Yield pool safety: underlying pegs, APY sustainability, emission dependence, exit depth |
| `launch` | `GET /v1/launch` | `$0.005` | pump.fun creator history: launch count, graduation record, self-buy curve flag |
| `launches` | `GET /v1/launches` | `$0.008` | Live 24h feed of pump.fun launches with creator context (poll with `?since=`) |
| `safety` | `GET /v1/safety` | `$0.008` | Solana token safety: mint/freeze authority, concentration, Token-2022, DexScreener market context + deployer record |
| `deployer` | `GET /v1/deployer` | `$0.008` | Full recorded launch history of a Solana wallet (772k+ deployers since 2026-08-10) |
| `deployer_batch` | `GET/POST /v1/deployer-batch` | `$0.015` | Batch check up to 50 wallets (`GET`) or 100 wallets (`POST` JSON) in one call |
| `evm_token` | `GET /v1/evm-token` | `$0.005` | EVM token safety & DEX liquidity (Base, Ethereum, Arbitrum, Optimism, Polygon, BSC) |
| `exit_cost` | `GET /v1/exit-cost` | `$0.010` | Real Solana exit cost at *your* size quoted against a live router |
| `stable` | `GET /v1/stable` | `$0.010` | Stablecoin peg analysis: hard anchor vs soft peg (90d history + live dislocation) |
| `known` | `GET /v1/known` | `$0.020` | 62 curated research notes feeds miss (dead bridges, ticker collisions, ended points) |

> **Bulk export (REST/x402 only):** Poolproof also offers a 24th endpoint, `GET /v1/export/creators` (`$0.250` USDC), streaming an hourly `~39 MB` `.csv.gz` snapshot of all 772k+ live-recorded pump.fun deployers (free JSON schema, SHA-256 manifest, and 20 sample rows at `GET /free/export/creators`). Because it is a large binary download, it is not exposed as an MCP tool.

---

## Environment Variables

| Variable | Default | Purpose |
|---|---|---|
| `POOLPROOF_EVM_PRIVATE_KEY` | *(unset)* | Optional Base wallet private key (`0x` + 64 hex) for x402 v2 auto-pay |
| `POOLPROOF_PAYMENT_MODE` | `auto` | `auto` (free tier → x402 on 429), `paid` (always x402), or `free` (never pay) |
| `POOLPROOF_MAX_PRICE_USDC` | `0.025` | Maximum USDC allowed per single paid call |
| `POOLPROOF_MAX_SESSION_USDC` | `0.50` | Maximum cumulative USDC spent across a session (concurrency-safe) |
| `POOLPROOF_ALLOWED_PAY_TO` | `0x11Efa031D56316bD63720d172f9d5c1448e9a21F` | Pinned recipient address for `https://poolproof.ru` |
| `POOLPROOF_BASE_URL` | `https://poolproof.ru` | Override API base URL (`https://` required except localhost) |
| `POOLPROOF_TIMEOUT_MS` | `30000` | Request timeout in ms (clamped `5000–120000`; paid settlement uses at least `60000`) |

---

## Development & Tests

```bash
npm install
npm test
```

Machine-readable endpoints:
- OpenAPI 3.1: `https://poolproof.ru/openapi.json`
- x402 v2 manifest: `https://poolproof.ru/.well-known/x402.json`
- MCP Server Card: `https://poolproof.ru/.well-known/mcp/server-card.json`
- A2A Agent Card: `https://poolproof.ru/.well-known/agent-card.json`
- ERC-8004 identity: `https://poolproof.ru/.well-known/agent-registration.json`
- `llms.txt` / `llms-full.txt`: `https://poolproof.ru/llms.txt` · `https://poolproof.ru/llms-full.txt`

## Agent Skill (`SKILL.md`)

A ready-to-use Agent Skill descriptor for Claude Code, Cursor, Codex, and skill marketplaces is included at [`skills/poolproof/SKILL.md`](skills/poolproof/SKILL.md).

## License

MIT
