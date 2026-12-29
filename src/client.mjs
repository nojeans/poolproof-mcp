import { formatAtomicUsdc } from "./config.mjs";
import { FALLBACK_TOOLS } from "./fallback-tools.mjs";
import {
  SpendGuard,
  buildPaymentSignatureHeader,
  decodePaymentResponse,
  loadAccount,
  parsePaymentRequired,
} from "./x402.mjs";

const TOOL_NAME_RE = /^[a-z0-9_]{1,64}$/;
const TOOLS_CACHE_TTL_MS = 5 * 60 * 1000;
const RATE_LIMIT_MARKER = "Free tier limit reached";
const USER_AGENT = "poolproof-mcp/1.0.2";

function validateArgsAgainstSchema(name, args, schema) {
  if (!isPlainObject(schema)) return null;
  const props = isPlainObject(schema.properties) ? schema.properties : {};
  const required = Array.isArray(schema.required) ? schema.required : [];

  for (const reqKey of required) {
    const val = args[reqKey];
    if (val === undefined || val === null || (typeof val === "string" && val.trim() === "")) {
      return `Missing required argument '${reqKey}' for tool '${name}'`;
    }
  }
  if (name === "arxiv") {
    const hasId = args.id !== undefined && args.id !== null && String(args.id).trim() !== "";
    const hasQ = args.q !== undefined && args.q !== null && String(args.q).trim() !== "";
    if (!hasId && !hasQ) {
      return "Tool 'arxiv' requires either 'id' or 'q'";
    }
  }
  if (name === "sec_filing") {
    const hasTicker = args.ticker !== undefined && args.ticker !== null && String(args.ticker).trim() !== "";
    const hasCik = args.cik !== undefined && args.cik !== null && String(args.cik).trim() !== "";
    if (!hasTicker && !hasCik) {
      return "Tool 'sec_filing' requires either 'ticker' or 'cik'";
    }
  }

  for (const [k, v] of Object.entries(args)) {
    if (v === undefined || v === null) continue;
    if (schema.additionalProperties === false && !(k in props)) {
      return `Unknown argument '${k}' for tool '${name}'`;
    }
    if (typeof v === "object" && !Array.isArray(v)) {
      return `Argument '${k}' must be a primitive value or array`;
    }
    const spec = props[k];
    if (!spec) continue;
    if (Array.isArray(spec.anyOf) && spec.anyOf.length > 0) {
      const okAny = spec.anyOf.some((branch) => {
        if (!isPlainObject(branch)) return false;
        if (branch.type === "string") {
          return typeof v === "string" && v.trim() !== "";
        }
        if (branch.type === "array") {
          if (!Array.isArray(v)) return false;
          if (typeof branch.minItems === "number" && v.length < branch.minItems) return false;
          if (typeof branch.maxItems === "number" && v.length > branch.maxItems) return false;
          if (branch.items?.type === "string" && v.some((x) => typeof x !== "string" || x.trim() === "")) {
            return false;
          }
          return true;
        }
        if (branch.type === "integer") {
          return typeof v === "number" && Number.isInteger(v);
        }
        if (branch.type === "number") {
          return typeof v === "number" && Number.isFinite(v);
        }
        if (branch.type === "boolean") {
          return typeof v === "boolean";
        }
        return false;
      });
      if (!okAny) {
        return `Argument '${k}' does not match expected format for tool '${name}'`;
      }
      continue;
    }
    if (spec.type === "array") {
      if (!Array.isArray(v)) {
        return `Argument '${k}' must be an array`;
      }
      if (typeof spec.minItems === "number" && v.length < spec.minItems) {
        return `Argument '${k}' must have at least ${spec.minItems} item(s)`;
      }
      if (typeof spec.maxItems === "number" && v.length > spec.maxItems) {
        return `Argument '${k}' must have at most ${spec.maxItems} item(s)`;
      }
      if (spec.items?.type === "string" && v.some((x) => typeof x !== "string")) {
        return `Argument '${k}' items must be strings`;
      }
      continue;
    }
    if (spec.type === "string" && typeof v !== "string") {
      return `Argument '${k}' must be a string`;
    }
    if (spec.type === "boolean" && typeof v !== "boolean") {
      return `Argument '${k}' must be a boolean`;
    }
    if (spec.type === "integer" && (typeof v !== "number" || !Number.isInteger(v))) {
      return `Argument '${k}' must be an integer`;
    }
    if (spec.type === "number" && (typeof v !== "number" || !Number.isFinite(v))) {
      return `Argument '${k}' must be a finite number`;
    }
    if ((spec.type === "integer" || spec.type === "number") && typeof spec.minimum === "number" && v < spec.minimum) {
      return `Argument '${k}' must be >= ${spec.minimum}`;
    }
    if ((spec.type === "integer" || spec.type === "number") && typeof spec.maximum === "number" && v > spec.maximum) {
      return `Argument '${k}' must be <= ${spec.maximum}`;
    }
    if (Array.isArray(spec.enum) && !spec.enum.includes(v)) {
      return `Argument '${k}' must be one of: ${spec.enum.join(", ")}`;
    }
  }
  return null;
}

export async function fetchBounded(url, init = {}, timeoutMs = 30000, maxBytes = 2 * 1024 * 1024) {
  const res = await fetch(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.body) {
    return { res, text: "" };
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error(`Response exceeded safety limit (${maxBytes} bytes)`);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return { res, text: Buffer.concat(chunks, total).toString("utf8") };
}

function isPlainObject(val) {
  return val !== null && typeof val === "object" && !Array.isArray(val);
}

function isRateLimitResult(result) {
  if (!result || result.isError !== true || !Array.isArray(result.content)) return false;
  return result.content.some(
    (c) => c && c.type === "text" && typeof c.text === "string" && c.text.includes(RATE_LIMIT_MARKER)
  );
}

export class PoolproofClient {
  constructor(config) {
    this.config = config;
    this.spendGuard = new SpendGuard(config.maxPriceAtomic, config.maxSessionAtomic);
    this._toolsCache = null;
    this._toolsFetchedAt = 0;
    this._accountPromise = null;
  }

  async _getAccount() {
    if (!this.config.privateKey) return null;
    if (!this._accountPromise) {
      this._accountPromise = loadAccount(this.config.privateKey).catch((err) => {
        this._accountPromise = null;
        throw err;
      });
    }
    return this._accountPromise;
  }

  async listTools({ forceRefresh = false } = {}) {
    const now = Date.now();
    if (!forceRefresh && this._toolsCache && now - this._toolsFetchedAt < TOOLS_CACHE_TTL_MS) {
      return this._toolsCache;
    }
    try {
      const { res, text } = await fetchBounded(
        `${this.config.baseUrl}/mcp`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            "User-Agent": USER_AGENT,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
        },
        Math.min(this.config.timeoutMs, 15000),
        this.config.maxResponseBytes
      );
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = JSON.parse(text);
      const rawTools = data?.result?.tools;
      if (!Array.isArray(rawTools) || rawTools.length === 0) {
        throw new Error("Invalid tools/list payload");
      }
      const valid = rawTools.filter(
        (t) =>
          isPlainObject(t) &&
          typeof t.name === "string" &&
          TOOL_NAME_RE.test(t.name) &&
          isPlainObject(t.inputSchema)
      );
      if (valid.length === 0) {
        throw new Error("No valid tools returned");
      }
      this._toolsCache = valid;
      this._toolsFetchedAt = now;
      return valid;
    } catch (err) {
      if (this._toolsCache) {
        return this._toolsCache;
      }
      process.stderr.write(
        `[poolproof-mcp] Could not reach ${this.config.baseUrl}/mcp (${err.message}); using bundled 23-tool schema.\n`
      );
      return FALLBACK_TOOLS;
    }
  }

  async _callFreeMcp(name, args) {
    const { res, text } = await fetchBounded(
      `${this.config.baseUrl}/mcp`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          "User-Agent": USER_AGENT,
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name, arguments: args },
        }),
      },
      this.config.timeoutMs,
      this.config.maxResponseBytes
    );
    if (res.status === 429) {
      return {
        content: [{ type: "text", text: "Free tier limit reached (HTTP 429)." }],
        isError: true,
      };
    }
    if (!res.ok) {
      throw new Error(`Upstream MCP returned HTTP ${res.status}`);
    }
    const data = JSON.parse(text);
    if (data?.error) {
      return {
        content: [{ type: "text", text: `Error: ${data.error.message || "upstream JSON-RPC error"}` }],
        isError: true,
      };
    }
    if (!isPlainObject(data?.result)) {
      throw new Error("Invalid MCP tools/call response");
    }
    return data.result;
  }

  _buildPaidRequest(path, args) {
    if (path === "/v1/deployer-batch") {
      let wallets;
      if (Array.isArray(args.wallets)) {
        if (args.wallets.some((w) => typeof w !== "string")) {
          throw new Error("wallets array items must be strings");
        }
        wallets = args.wallets.map((w) => w.trim()).filter(Boolean);
      } else if (typeof args.wallets === "string") {
        wallets = args.wallets.split(",").map((w) => w.trim()).filter(Boolean);
      } else {
        throw new Error("wallets must be a comma-separated string or array of Solana addresses");
      }
      if (wallets.length === 0 || wallets.length > 100) {
        throw new Error("wallets must contain between 1 and 100 Solana addresses");
      }
      return {
        url: `${this.config.baseUrl}${path}`,
        init: {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            "User-Agent": USER_AGENT,
          },
          body: JSON.stringify({ wallets }),
        },
      };
    }

    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(args)) {
      if (v === undefined || v === null) continue;
      if (Array.isArray(v)) {
        params.set(k, v.map((x) => String(x)).join(","));
      } else if (typeof v === "boolean") {
        params.set(k, v ? "true" : "false");
      } else if (typeof v === "object") {
        throw new Error(`Argument '${k}' must be a primitive value or array`);
      } else {
        params.set(k, String(v));
      }
    }
    const qs = params.toString();
    return {
      url: `${this.config.baseUrl}${path}${qs ? `?${qs}` : ""}`,
      init: {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      },
    };
  }

  async _callPaid(path, args) {
    if (!this.config.privateKey) {
      return {
        content: [
          {
            type: "text",
            text: `Paid x402 call to ${path} requires POOLPROOF_EVM_PRIVATE_KEY (Base USDC wallet).`,
          },
        ],
        isError: true,
      };
    }

    let reqSpec;
    try {
      reqSpec = this._buildPaidRequest(path, args);
    } catch (err) {
      return {
        content: [{ type: "text", text: `Invalid arguments: ${err.message}` }],
        isError: true,
      };
    }

    // Step 1: initial unpaid request to fetch canonical x402 v2 challenge.
    const first = await fetchBounded(
      reqSpec.url,
      reqSpec.init,
      this.config.timeoutMs,
      this.config.maxResponseBytes
    );
    if (first.res.status === 200) {
      let bodyJson;
      try {
        bodyJson = JSON.parse(first.text);
      } catch {
        bodyJson = { ok: true, raw: first.text };
      }
      return {
        content: [{ type: "text", text: JSON.stringify(bodyJson, null, 2) }],
        isError: bodyJson?.ok === false,
      };
    }
    if (first.res.status !== 402) {
      return {
        content: [
          {
            type: "text",
            text: `Expected HTTP 402 challenge from ${path}, received HTTP ${first.res.status}: ${first.text.slice(0, 300)}`,
          },
        ],
        isError: true,
      };
    }

    // Step 2: validate x402 v2 challenge (chain, USDC contract, recipient, amount).
    let parsed;
    try {
      parsed = parsePaymentRequired(first.res, first.text, this.config.allowedPayTo);
    } catch (err) {
      return {
        content: [{ type: "text", text: `x402 challenge rejected: ${err.message}` }],
        isError: true,
      };
    }

    // Step 3: reserve budget atomically before signing or sending.
    let reservation;
    try {
      reservation = this.spendGuard.reserve(parsed.amountAtomic);
    } catch (err) {
      return {
        content: [{ type: "text", text: `x402 budget guard blocked payment: ${err.message}` }],
        isError: true,
      };
    }

    // Step 4: sign EIP-3009 authorization (any failure here definitely never settled).
    let paymentSig;
    try {
      const account = await this._getAccount();
      paymentSig = await buildPaymentSignatureHeader(parsed.pr, parsed.accepted, account);
    } catch (err) {
      reservation.release();
      return {
        content: [{ type: "text", text: `x402 signing failed: ${err.message}` }],
        isError: true,
      };
    }

    // Step 5: retry request with PAYMENT-SIGNATURE using a settlement-safe timeout (>=60s).
    let retry;
    try {
      const retryHeaders = {
        ...reqSpec.init.headers,
        "PAYMENT-SIGNATURE": paymentSig,
      };
      const paidTimeoutMs = Math.max(this.config.timeoutMs, 60000);
      retry = await fetchBounded(
        reqSpec.url,
        { ...reqSpec.init, headers: retryHeaders },
        paidTimeoutMs,
        this.config.maxResponseBytes
      );
    } catch (err) {
      const isTimeoutOrAbort = err?.name === "TimeoutError" || err?.name === "AbortError";
      if (isTimeoutOrAbort) {
        // Authorization was already transmitted; keep reservation committed to avoid overspending on retry.
        reservation.commit();
        return {
          content: [
            {
              type: "text",
              text:
                `x402 paid request to ${path} timed out after sending PAYMENT-SIGNATURE (${err.message}). ` +
                "The signed authorization may still settle on Base; session budget remains reserved for safety.",
            },
          ],
          isError: true,
        };
      }
      reservation.release();
      return {
        content: [{ type: "text", text: `x402 paid request failed: ${err.message}` }],
        isError: true,
      };
    }

    // Step 6: reconcile spend reservation and return structured tool result.
    if (retry.res.status !== 200) {
      let detail = retry.text.slice(0, 300);
      let errJson = null;
      try {
        errJson = JSON.parse(retry.text);
        if (errJson?.error) detail = String(errJson.error).slice(0, 240);
      } catch {
        // Keep truncated raw text.
      }
      const errDetailStr = String(errJson?.detail || "");
      const definitelyNotSettled =
        retry.res.status < 500 ||
        errJson?.payment_settled === false ||
        errDetailStr.includes("was not consumed");
      if (definitelyNotSettled) {
        reservation.release();
      } else {
        // Ambiguous 5xx: authorization was already transmitted, keep budget reserved.
        reservation.commit();
        detail += " (settlement status unknown; session budget remains reserved for safety)";
      }
      return {
        content: [
          {
            type: "text",
            text: `x402 paid request to ${path} returned HTTP ${retry.res.status}: ${detail}`,
          },
        ],
        isError: true,
      };
    }

    const payResp = decodePaymentResponse(retry.res.headers.get("payment-response"));
    if (payResp && payResp.success === false) {
      reservation.release();
    } else {
      reservation.commit();
    }

    let bodyJson;
    try {
      bodyJson = JSON.parse(retry.text);
    } catch {
      bodyJson = { ok: true, raw: retry.text };
    }

    const result = {
      content: [{ type: "text", text: JSON.stringify(bodyJson, null, 2) }],
      ...(isPlainObject(bodyJson) ? { structuredContent: bodyJson } : {}),
      isError: bodyJson?.ok === false,
    };
    if (payResp?.success !== false) {
      result._meta = {
        x402: {
          paidUsdc: formatAtomicUsdc(parsed.amountAtomic),
          network: parsed.accepted.network,
          ...(payResp?.transaction ? { transaction: payResp.transaction } : {}),
        },
      };
    }
    return result;
  }

  async callTool(name, rawArgs) {
    if (typeof name !== "string" || !TOOL_NAME_RE.test(name)) {
      return {
        content: [{ type: "text", text: "Invalid tool name" }],
        isError: true,
      };
    }
    let tools = await this.listTools();
    let toolDef = tools.find((t) => t.name === name);
    if (!toolDef) {
      tools = await this.listTools({ forceRefresh: true });
      toolDef = tools.find((t) => t.name === name);
      if (!toolDef) {
        return {
          content: [{ type: "text", text: `Unknown tool: ${name}` }],
          isError: true,
        };
      }
    }

    if (rawArgs !== undefined && rawArgs !== null && !isPlainObject(rawArgs)) {
      return {
        content: [{ type: "text", text: "Invalid arguments: expected JSON object" }],
        isError: true,
      };
    }
    const args = rawArgs ? { ...rawArgs } : {};
    const schemaErr = validateArgsAgainstSchema(name, args, toolDef.inputSchema);
    if (schemaErr) {
      return {
        content: [{ type: "text", text: `Invalid arguments: ${schemaErr}` }],
        isError: true,
      };
    }
    const path = `/v1/${name.replace(/_/g, "-")}`;

    if (this.config.paymentMode === "paid") {
      return this._callPaid(path, args);
    }

    let freeRes;
    try {
      freeRes = await this._callFreeMcp(name, args);
    } catch (err) {
      return {
        content: [{ type: "text", text: `Poolproof request failed: ${err.message}` }],
        isError: true,
      };
    }

    if (!isRateLimitResult(freeRes)) {
      return freeRes;
    }

    if (this.config.paymentMode === "free" || !this.config.privateKey) {
      const baseMsg = freeRes.content?.[0]?.text || "Free tier limit reached.";
      return {
        content: [
          {
            type: "text",
            text:
              `${baseMsg}\n\n` +
              "Tip: Set POOLPROOF_EVM_PRIVATE_KEY (a dedicated Base USDC wallet with small balance) " +
              "to enable automatic x402 v2 micro-payments when the free tier limit is reached.",
          },
        ],
        isError: true,
      };
    }

    return this._callPaid(path, args);
  }
}
