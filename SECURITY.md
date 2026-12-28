# Security Policy

## Reporting a Vulnerability

If you discover a security issue in `poolproof-mcp` or the hosted Poolproof API (`https://poolproof.ru`), please report it privately through GitHub Security Advisories:

- https://github.com/nojeans/poolproof-mcp/security/advisories/new

Please include reproduction steps and impact. Do **not** post secrets, private keys, or exploit payloads against live third-party services in public issues.

## Key Safety Guidance

- `POOLPROOF_EVM_PRIVATE_KEY` is completely optional. Omit it to run in free-tier-only mode (`3 calls/hour/IP`).
- If you enable automatic x402 v2 Base USDC payments, always use a **dedicated low-balance hot wallet** (e.g. `$1–$5` USDC on Base). Never pass a main treasury or personal hardware-backed key.
- `poolproof-mcp` enforces hard per-call (`POOLPROOF_MAX_PRICE_USDC`), session (`POOLPROOF_MAX_SESSION_USDC`), chain (`eip155:8453`), USDC contract, and recipient (`POOLPROOF_ALLOWED_PAY_TO`, pinned to Poolproof by default) checks before signing any EIP-3009 authorization.
- Ambiguous `5xx` responses or network timeouts after transmitting `PAYMENT-SIGNATURE` keep the spend reservation committed to prevent accidental overspending.

## Supported Versions

Only the latest release on `main` / npm receives security updates.
