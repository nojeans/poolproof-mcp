import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { verifyTypedData } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { PoolproofClient, fetchBounded } from "../src/client.mjs";
import { FALLBACK_TOOLS } from "../src/fallback-tools.mjs";
import {
  BASE_CAIP2,
  BASE_CHAIN_ID,
  OFFICIAL_PAY_TO,
  USDC_BASE,
  loadConfig,
  normalizeBaseUrl,
  normalizePrivateKey,
  parseUsdcToAtomic,
} from "../src/config.mjs";
import {
  SpendGuard,
  buildPaymentSignatureHeader,
  decodeBase64Json,
  parsePaymentRequired,
} from "../src/x402.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BIN_PATH = path.resolve(__dirname, "..", "bin", "poolproof-mcp.mjs");

// Standard publicly documented Hardhat/Anvil dummy test key #0 (NOT a real wallet).
const TEST_PRIVATE_KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80";
const TEST_ACCOUNT = privateKeyToAccount(TEST_PRIVATE_KEY);
const TEST_RECIPIENT = "0x11Efa031D56316bD63720d172f9d5c1448e9a21F";

function makePr(amountAtomic = "4000", overrides = {}) {
  return {
    x402Version: 2,
    error: "PAYMENT-SIGNATURE header is required",
    resource: { url: "https://example.local/v1/read", description: "test", mimeType: "application/json" },
    accepts: [
      {
        scheme: "exact",
        network: BASE_CAIP2,
        amount: amountAtomic,
        asset: USDC_BASE,
        payTo: TEST_RECIPIENT,
        maxTimeoutSeconds: 300,
        extra: { name: "USD Coin", version: "2" },
        ...overrides,
      },
    ],
  };
}

function startMockServer(handler) {
  return new Promise((resolve) => {
    const srv = http.createServer(handler);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      resolve({ srv, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

test("config: parseUsdcToAtomic handles exact decimals and rejects bad inputs", () => {
  assert.equal(parseUsdcToAtomic("0.003"), 3000n);
  assert.equal(parseUsdcToAtomic("0.025"), 25000n);
  assert.equal(parseUsdcToAtomic("1"), 1000000n);
  assert.equal(parseUsdcToAtomic("0.123456"), 123456n);
  assert.throws(() => parseUsdcToAtomic("0"));
  assert.throws(() => parseUsdcToAtomic("-0.01"));
  assert.throws(() => parseUsdcToAtomic("0.1234567"));
  assert.throws(() => parseUsdcToAtomic("abc"));
});

test("config: normalizeBaseUrl allows https and loopback http only", () => {
  assert.equal(normalizeBaseUrl("https://poolproof.ru/"), "https://poolproof.ru");
  assert.equal(normalizeBaseUrl("http://127.0.0.1:8402/"), "http://127.0.0.1:8402");
  assert.equal(normalizeBaseUrl("http://localhost:3000"), "http://localhost:3000");
  assert.throws(() => normalizeBaseUrl("http://example.com"));
  assert.throws(() => normalizeBaseUrl("https://user:pass@poolproof.ru"));
  assert.throws(() => normalizeBaseUrl("ftp://poolproof.ru"));
});

test("config: normalizePrivateKey never leaks malformed key value in error message", () => {
  assert.equal(normalizePrivateKey(undefined), null);
  assert.equal(normalizePrivateKey(""), null);
  assert.equal(normalizePrivateKey(TEST_PRIVATE_KEY.slice(2)), TEST_PRIVATE_KEY);
  const badSecret = "SUPER_SECRET_BAD_KEY_DO_NOT_ECHO_12345";
  assert.throws(
    () => normalizePrivateKey(badSecret),
    (err) => !err.message.includes(badSecret)
  );
  const cfg = loadConfig({});
  assert.equal(cfg.allowedPayTo, OFFICIAL_PAY_TO);
  assert.equal(cfg.paymentMode, "auto");
  // Even on non-default base URL, recipient stays pinned to OFFICIAL_PAY_TO unless overridden.
  const cfgCustom = loadConfig({ POOLPROOF_BASE_URL: "https://poolproof.ru." });
  assert.equal(cfgCustom.allowedPayTo, OFFICIAL_PAY_TO);
  // Zero scalar out of secp256k1 range fails cleanly.
  assert.throws(() => normalizePrivateKey("0".repeat(64)), /secp256k1/);
});

test("x402: SpendGuard enforces per-call, cumulative, and concurrent reservations", () => {
  const g = new SpendGuard(10000n, 15000n);
  assert.throws(() => g.reserve(10001n), /POOLPROOF_MAX_PRICE_USDC/);
  const r1 = g.reserve(8000n);
  assert.throws(() => g.reserve(8000n), /POOLPROOF_MAX_SESSION_USDC/);
  r1.release();
  r1.release(); // idempotent
  const r2 = g.reserve(8000n);
  r2.commit();
  r2.commit(); // idempotent
  assert.equal(g.snapshot().spentAtomic, 8000n);
  assert.equal(g.snapshot().inFlightAtomic, 0n);
  const r3 = g.reserve(7000n);
  r3.commit();
  assert.equal(g.snapshot().spentAtomic, 15000n);
  assert.throws(() => g.reserve(1n), /POOLPROOF_MAX_SESSION_USDC/);
});

test("x402: parsePaymentRequired validates chain, asset, payTo, and domain", () => {
  const mkRes = (pr) => ({
    headers: new Headers({
      "payment-required": Buffer.from(JSON.stringify(pr)).toString("base64"),
    }),
  });
  const ok = parsePaymentRequired(mkRes(makePr("4000")), "", TEST_RECIPIENT);
  assert.equal(ok.amountAtomic, 4000n);

  assert.throws(() => parsePaymentRequired(mkRes(makePr("4000", { network: "eip155:1" })), "", TEST_RECIPIENT));
  assert.throws(() => parsePaymentRequired(mkRes(makePr("4000", { asset: "0x0000000000000000000000000000000000000001" })), "", TEST_RECIPIENT));
  assert.throws(() => parsePaymentRequired(mkRes(makePr("4000", { payTo: "0x0000000000000000000000000000000000000002" })), "", TEST_RECIPIENT));
  assert.throws(() => parsePaymentRequired(mkRes(makePr("0")), "", TEST_RECIPIENT));
  assert.throws(() => parsePaymentRequired(mkRes(makePr("4000", { extra: { name: "Fake", version: "2" } })), "", TEST_RECIPIENT));
});

test("x402: EIP-3009 TransferWithAuthorization signature verifies cleanly with viem", async () => {
  const pr = makePr("4000");
  const hdr = await buildPaymentSignatureHeader(pr, pr.accepts[0], TEST_ACCOUNT);
  const decoded = decodeBase64Json(hdr);
  assert.equal(decoded.x402Version, 2);
  assert.equal(decoded.payload.authorization.from, TEST_ACCOUNT.address);
  assert.equal(decoded.payload.authorization.to, TEST_RECIPIENT);
  assert.equal(decoded.payload.authorization.value, "4000");

  const valid = await verifyTypedData({
    address: TEST_ACCOUNT.address,
    domain: {
      name: "USD Coin",
      version: "2",
      chainId: BASE_CHAIN_ID,
      verifyingContract: USDC_BASE,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      from: decoded.payload.authorization.from,
      to: decoded.payload.authorization.to,
      value: BigInt(decoded.payload.authorization.value),
      validAfter: BigInt(decoded.payload.authorization.validAfter),
      validBefore: BigInt(decoded.payload.authorization.validBefore),
      nonce: decoded.payload.authorization.nonce,
    },
    signature: decoded.payload.signature,
  });
  assert.equal(valid, true);
});

test("client: free-tier 429 automatically falls back to x402 v2 payment and POST deployer-batch", async () => {
  const seen = [];
  const { srv, url } = await startMockServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8");
    seen.push({ method: req.method, url: req.url, sig: Boolean(req.headers["payment-signature"]), body });

    if (req.url === "/mcp") {
      const rpc = JSON.parse(body);
      if (rpc.method === "tools/list") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            result: {
              tools: [
                {
                  name: "http_check",
                  description: "check",
                  inputSchema: {
                    type: "object",
                    properties: { url: { type: "string" } },
                    required: ["url"],
                    additionalProperties: false,
                  },
                },
                {
                  name: "deployer_batch",
                  description: "batch",
                  inputSchema: {
                    type: "object",
                    properties: { wallets: { anyOf: [{ type: "string" }, { type: "array" }] } },
                    required: ["wallets"],
                    additionalProperties: false,
                  },
                },
              ],
            },
          })
        );
        return;
      }
      if (rpc.method === "tools/call") {
        if (rpc.params.name === "http_check" && seen.filter((s) => s.url === "/mcp").length === 2) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              jsonrpc: "2.0",
              id: rpc.id,
              result: { content: [{ type: "text", text: '{"ok":true,"mode":"free"}' }], isError: false },
            })
          );
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            result: { content: [{ type: "text", text: "Free tier limit reached." }], isError: true },
          })
        );
        return;
      }
    }

    if (req.url.startsWith("/v1/http-check") || req.url === "/v1/deployer-batch") {
      const amt = req.url === "/v1/deployer-batch" ? "15000" : "3000";
      if (!req.headers["payment-signature"]) {
        const pr = makePr(amt);
        res.writeHead(402, {
          "Content-Type": "application/json",
          "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(pr)).toString("base64"),
        });
        res.end(JSON.stringify(pr));
        return;
      }
      const p = decodeBase64Json(req.headers["payment-signature"]);
      assert.equal(p.x402Version, 2);
      assert.equal(p.accepted.amount, amt);
      res.writeHead(200, {
        "Content-Type": "application/json",
        "PAYMENT-RESPONSE": Buffer.from(
          JSON.stringify({ success: true, transaction: "0xdeadbeef", network: BASE_CAIP2 })
        ).toString("base64"),
      });
      res.end(JSON.stringify({ ok: true, paid: true, method: req.method, path: req.url, body: body || null }));
      return;
    }

    res.writeHead(404);
    res.end();
  });

  try {
    const client = new PoolproofClient(
      loadConfig({
        POOLPROOF_BASE_URL: url,
        POOLPROOF_PAYMENT_MODE: "auto",
        POOLPROOF_EVM_PRIVATE_KEY: TEST_PRIVATE_KEY,
        POOLPROOF_ALLOWED_PAY_TO: TEST_RECIPIENT,
      })
    );

    // 1. Free call succeeds without signing.
    const freeRes = await client.callTool("http_check", { url: "https://example.com" });
    assert.equal(freeRes.isError, false);
    assert.match(freeRes.content[0].text, /"mode":"free"/);
    assert.equal(client.spendGuard.snapshot().spentAtomic, 0n);

    // 2. Rate-limited free call triggers automatic x402 v2 payment (GET).
    const paidGet = await client.callTool("http_check", { url: "https://example.com" });
    assert.equal(paidGet.isError, false);
    assert.equal(paidGet._meta.x402.paidUsdc, "0.003");
    assert.equal(paidGet._meta.x402.transaction, "0xdeadbeef");
    assert.equal(client.spendGuard.snapshot().spentAtomic, 3000n);

    // 3. deployer_batch sends POST JSON body on paid path.
    const w1 = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
    const w2 = "So11111111111111111111111111111111111111112";
    const paidPost = await client.callTool("deployer_batch", { wallets: [w1, w2] });
    assert.equal(paidPost.isError, false);
    const parsedBody = JSON.parse(paidPost.content[0].text);
    assert.equal(parsedBody.method, "POST");
    assert.deepEqual(JSON.parse(parsedBody.body), { wallets: [w1, w2] });
    assert.equal(client.spendGuard.snapshot().spentAtomic, 18000n);

    // 4. Path traversal tool name and missing/unknown args rejected BEFORE paying.
    const bad = await client.callTool("../../health", {});
    assert.equal(bad.isError, true);
    const missingArg = await client.callTool("http_check", {});
    assert.equal(missingArg.isError, true);
    assert.match(missingArg.content[0].text, /Missing required argument/);
    const unknownArg = await client.callTool("http_check", { url: "https://example.com", link: "x" });
    assert.equal(unknownArg.isError, true);
    assert.match(unknownArg.content[0].text, /Unknown argument/);
    const objArg = await client.callTool("http_check", { url: { nested: 1 } });
    assert.equal(objArg.isError, true);
    assert.equal(client.spendGuard.snapshot().spentAtomic, 18000n);
    assert.ok(paidPost.structuredContent?.paid);
  } finally {
    srv.close();
  }
});

test("client: raw HTTP 429 from /mcp triggers x402 v2 auto-pay fallback in auto mode", async () => {
  const { srv, url } = await startMockServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString("utf8");
    if (req.url === "/mcp") {
      const rpc = JSON.parse(body);
      if (rpc.method === "tools/list") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: rpc.id,
            result: {
              tools: [
                {
                  name: "chain",
                  description: "chain",
                  inputSchema: { type: "object", properties: { chain: { type: "string" } }, required: ["chain"], additionalProperties: false },
                },
              ],
            },
          })
        );
        return;
      }
      res.writeHead(429, { "Content-Type": "text/plain" });
      res.end("Too Many Requests");
      return;
    }
    if (req.url.startsWith("/v1/chain")) {
      if (!req.headers["payment-signature"]) {
        const pr = makePr("3000");
        res.writeHead(402, {
          "Content-Type": "application/json",
          "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(pr)).toString("base64"),
        });
        res.end(JSON.stringify(pr));
        return;
      }
      res.writeHead(200, {
        "Content-Type": "application/json",
        "PAYMENT-RESPONSE": Buffer.from(JSON.stringify({ success: true, network: BASE_CAIP2 })).toString("base64"),
      });
      res.end(JSON.stringify({ ok: true, chain: "Base" }));
      return;
    }
    res.writeHead(404);
    res.end();
  });
  try {
    const client = new PoolproofClient(
      loadConfig({
        POOLPROOF_BASE_URL: url,
        POOLPROOF_PAYMENT_MODE: "auto",
        POOLPROOF_EVM_PRIVATE_KEY: TEST_PRIVATE_KEY,
        POOLPROOF_ALLOWED_PAY_TO: TEST_RECIPIENT,
      })
    );
    const out = await client.callTool("chain", { chain: "Base" });
    assert.equal(out.isError, false);
    assert.equal(out._meta.x402.paidUsdc, "0.003");
  } finally {
    srv.close();
  }
});

test("manifests: server.json description <= 100 chars", async () => {
  const fs = await import("node:fs");
  const sj = JSON.parse(fs.readFileSync(path.resolve(__dirname, "..", "server.json"), "utf8"));
  assert.ok(sj.description.length <= 100, `description too long: ${sj.description.length}`);
});

test("fallback tools: includes all 23 tools and validates sec_filing ticker/cik before paying", async () => {
  assert.equal(FALLBACK_TOOLS.length, 23);
  const names = new Set(FALLBACK_TOOLS.map((t) => t.name));
  for (const expected of ["sec_filing", "pkg_audit", "evm_token", "hip3_rwa", "perp_spreads", "hl_microstructure", "defi_liquidations"]) {
    assert.ok(names.has(expected), `missing fallback tool: ${expected}`);
  }
  const client = new PoolproofClient(
    loadConfig({
      POOLPROOF_BASE_URL: "http://127.0.0.1:1",
      POOLPROOF_PAYMENT_MODE: "auto",
      POOLPROOF_EVM_PRIVATE_KEY: TEST_PRIVATE_KEY,
      POOLPROOF_ALLOWED_PAY_TO: TEST_RECIPIENT,
      POOLPROOF_TIMEOUT_MS: "5000",
    })
  );
  const res = await client.callTool("sec_filing", {});
  assert.equal(res.isError, true);
  assert.match(res.content[0].text, /requires either 'ticker' or 'cik'/);
  assert.equal(client.spendGuard.snapshot().spentAtomic, 0n);
});

test("client: fetchBounded rejects redirects and oversized bodies", async () => {
  const { srv, url } = await startMockServer((req, res) => {
    if (req.url === "/redir") {
      res.writeHead(302, { Location: "https://evil.example/steal" });
      res.end();
      return;
    }
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("A".repeat(4096));
  });
  try {
    await assert.rejects(() => fetchBounded(`${url}/redir`, {}, 5000, 1024));
    await assert.rejects(() => fetchBounded(`${url}/big`, {}, 5000, 1024), /safety limit/);
  } finally {
    srv.close();
  }
});

test("stdio bin: initialize + tools/list work cleanly against mock server (no stdout pollution)", async () => {
  const { srv, url } = await startMockServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const rpc = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        jsonrpc: "2.0",
        id: rpc.id,
        result: {
          tools: [{ name: "chain", description: "chain check", inputSchema: { type: "object" } }],
        },
      })
    );
  });

  try {
    const child = spawn(process.execPath, [BIN_PATH], {
      env: { ...process.env, POOLPROOF_BASE_URL: url, POOLPROOF_PAYMENT_MODE: "free" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let outBuf = "";
    let errBuf = "";
    const lines = [];
    child.stdout.on("data", (d) => {
      outBuf += d.toString("utf8");
      let idx;
      while ((idx = outBuf.indexOf("\n")) >= 0) {
        const line = outBuf.slice(0, idx).trim();
        outBuf = outBuf.slice(idx + 1);
        if (line) lines.push(JSON.parse(line));
      }
    });
    child.stderr.on("data", (d) => {
      errBuf += d.toString("utf8");
    });

    child.stdin.write(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1.0" } },
      }) + "\n"
    );
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");

    const deadline = Date.now() + 8000;
    while (lines.length < 2 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 50));
    }
    child.kill();
    assert.equal(lines.length, 2, `Expected 2 JSON-RPC responses, stderr=${errBuf}`);
    assert.equal(lines[0].result.serverInfo.name, "poolproof-mcp");
    assert.equal(lines[1].result.tools.length, 1);
    assert.equal(lines[1].result.tools[0].name, "chain");
  } finally {
    srv.close();
  }
});

test("client: validates deployer_batch anyOf schema before calling or paying", async () => {
  const client = new PoolproofClient(
    loadConfig({
      POOLPROOF_BASE_URL: "http://127.0.0.1:1",
      POOLPROOF_PAYMENT_MODE: "auto",
      POOLPROOF_EVM_PRIVATE_KEY: TEST_PRIVATE_KEY,
      POOLPROOF_ALLOWED_PAY_TO: TEST_RECIPIENT,
      POOLPROOF_TIMEOUT_MS: "5000",
    })
  );
  const badNum = await client.callTool("deployer_batch", { wallets: 12345 });
  assert.equal(badNum.isError, true);
  assert.match(badNum.content[0].text, /does not match expected format/);
  const emptyArr = await client.callTool("deployer_batch", { wallets: [] });
  assert.equal(emptyArr.isError, true);
  assert.match(emptyArr.content[0].text, /does not match expected format/);
  const badElem = await client.callTool("deployer_batch", { wallets: ["abc", 42] });
  assert.equal(badElem.isError, true);
  assert.match(badElem.content[0].text, /does not match expected format/);
  assert.equal(client.spendGuard.snapshot().spentAtomic, 0n);
});

test("client: 503 with payment_settled:false releases SpendGuard; unknown 503 commits it", async () => {
  let mode = "unsettled";
  const { srv, url } = await startMockServer(async (req, res) => {
    if (req.url.startsWith("/v1/chain")) {
      if (!req.headers["payment-signature"]) {
        const pr = makePr("3000");
        res.writeHead(402, {
          "Content-Type": "application/json",
          "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(pr)).toString("base64"),
        });
        res.end(JSON.stringify(pr));
        return;
      }
      res.writeHead(503, { "Content-Type": "application/json" });
      if (mode === "unsettled") {
        res.end(JSON.stringify({ ok: false, error: "upstream check failed", payment_settled: false }));
      } else {
        res.end(JSON.stringify({ error: "payment settlement status unknown" }));
      }
      return;
    }
    res.writeHead(404);
    res.end();
  });

  try {
    const client = new PoolproofClient(
      loadConfig({
        POOLPROOF_BASE_URL: url,
        POOLPROOF_PAYMENT_MODE: "paid",
        POOLPROOF_EVM_PRIVATE_KEY: TEST_PRIVATE_KEY,
        POOLPROOF_ALLOWED_PAY_TO: TEST_RECIPIENT,
      })
    );
    const r1 = await client.callTool("chain", { chain: "Base" });
    assert.equal(r1.isError, true);
    assert.equal(client.spendGuard.snapshot().spentAtomic, 0n);
    assert.equal(client.spendGuard.snapshot().inFlightAtomic, 0n);

    mode = "unknown";
    const r2 = await client.callTool("chain", { chain: "Base" });
    assert.equal(r2.isError, true);
    assert.match(r2.content[0].text, /settlement status unknown/);
    assert.equal(client.spendGuard.snapshot().spentAtomic, 3000n);
    assert.equal(client.spendGuard.snapshot().inFlightAtomic, 0n);
  } finally {
    srv.close();
  }
});
