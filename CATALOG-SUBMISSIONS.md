# Poolproof Catalog Status (Verified 2026-12-29)

All live listings and submission statuses for Poolproof (`https://poolproof.ru`, `https://github.com/nojeans/poolproof-mcp`, `https://www.npmjs.com/package/poolproof-mcp`).

- **Name:** `Poolproof` / `poolproof-mcp`
- **npm Package:** `https://www.npmjs.com/package/poolproof-mcp` (`npx -y poolproof-mcp`, `1.0.2`)
- **Repository:** `https://github.com/nojeans/poolproof-mcp` (12 discovery topics, CI workflow, `SECURITY.md`, `glama.json`)
- **Remote MCP (Streamable HTTP):** `https://poolproof.ru/mcp` (`23` interactive JSON tools with `annotations`)
- **OpenAPI 3.1 (`1.5.0`):** `https://poolproof.ru/openapi.json` (`24` endpoints)
- **Discovery Manifests:** `/.well-known/x402.json` (v2), `/.well-known/x402` (v1/v2), `/.well-known/mcp/server-card.json`, `/.well-known/agent-card.json` (A2A), `/.well-known/glama.json`, `/.well-known/security.txt`, `/llms-full.txt`

---

## Live / Auto-Indexed Catalogs ($0)

1. **Coinbase x402 Bazaar — LIVE (`24/24`)**
   - Indexed via Coinbase CDP Facilitator across all 24 endpoints (23 interactive JSON tools `$0.003–$0.020` + `/v1/export/creators` `$0.250` hourly `.csv.gz` export of 772k+ deployers).
2. **Official MCP Registry (`registry.modelcontextprotocol.io`) — LIVE (`2` entries)**
   - `io.github.nojeans/poolproof-mcp@1.0.2` (`status: "active"`, published via GitHub Actions OIDC workflow `.github/workflows/publish-mcp-registry.yml`).
   - Verify: `https://registry.modelcontextprotocol.io/v0/servers?search=poolproof-mcp`
   - Legacy remote entry `ru.poolproof/checks` is also still `active`.
3. **Glama (`glama.ai`) — LIVE (Auto-Indexed)**
   - Stdio package: `https://glama.ai/mcp/servers/nojeans/poolproof-mcp` (license **A**, quality **A**, maintenance **B**)
   - Remote connector: `https://glama.ai/mcp/connectors/ru.poolproof/checks`
   - Note: Claiming/editing manually via "Add Server" requires account sign-up + Altcha CAPTCHA.
4. **ERC-8004 On-Chain Identity (Base Mainnet) — LIVE (`agentId: 1242869`)**
   - Registry (`IdentityRegistry` v2.0.0): `eip155:8453:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432`
   - Token / Agent URI & domain verification: `https://poolproof.ru/.well-known/agent-registration.json`
   - Owner & verified `agentWallet`: `0x11Efa031D56316bD63720d172f9d5c1448e9a21F`
   - Mint tx: `0xaa60021564d71fb098768186ee738cb08e366113cc7d876f0294b4c5862390d3` (block `75857289`)
   - Explorer (`8004scan.io`): `https://www.8004scan.io/agents/base/1242869` (auto-indexed: `name: "Poolproof"`, `x402_supported: true`, `supported_protocols: ["MCP", "OASF", "Web"]`)

## Checked Catalogs — Status & Reason (Not Submitted at $0 Budget)

4. **PulseMCP (`pulsemcp.com/submit`) — PAUSED (Auto-picks from Official MCP Registry)**
   - Manual submissions paused since Sep 3, 2026; PulseMCP explicitly advises publishing to the Official MCP Registry for automatic pickup (already completed).
5. **Smithery (`smithery.ai`) — SHUT DOWN Self-Serve**
   - Smithery shut down proxy, CLI, accounts, and `/new` on Oct 31, 2026 (now part of Arcade.dev as a curated directory of verified servers).
6. **MCP.so (`mcp.so/submit`) — PAID ONLY (`$69` Standard / `$99` Launch Boost)**
   - No free submission option found; skipped per `$0` budget.
7. **MCP Market (`mcpmarket.com/submit`) — PAID ONLY (`$29` one-time)**
   - No free submission button; `/server/poolproof-mcp` currently 404; skipped per `$0` budget.
8. **PayAI Ecosystem (`payai.network/ecosystem`) — REQUIRES TWITTER/X, LOGO & PAYAI STATEMENT**
   - Submission via GitHub issue (`PayAINetwork/payai-website` `add-project.yml`) requires live primary PayAI settlement proof, public PayAI statement URL, Twitter/X URL, and uploaded square logo PNG/JPG/WebP. Poolproof uses Coinbase CDP as primary facilitator and PayAI as fallback.
9. **x402.org (`/ecosystem`) — 404**
   - Ecosystem directory link removed; homepage links only to `github.com/x402-foundation/x402`.
