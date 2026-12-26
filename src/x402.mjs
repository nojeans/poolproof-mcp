import crypto from "node:crypto";
import { BASE_CAIP2, BASE_CHAIN_ID, USDC_BASE, formatAtomicUsdc } from "./config.mjs";

const POSITIVE_INT_RE = /^\d+$/;
const ETH_ADDR_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * Concurrency-safe atomic USDC budget guard for a single MCP session.
 * Concurrent tool calls reserve budget upfront so parallel requests cannot race
 * past maxSessionAtomic.
 */
export class SpendGuard {
  constructor(maxPriceAtomic, maxSessionAtomic) {
    this.maxPriceAtomic = BigInt(maxPriceAtomic);
    this.maxSessionAtomic = BigInt(maxSessionAtomic);
    this.spentAtomic = 0n;
    this.inFlightAtomic = 0n;
  }

  reserve(amountAtomic) {
    const amount = BigInt(amountAtomic);
    if (amount <= 0n) {
      throw new Error("Payment amount must be greater than zero");
    }
    if (amount > this.maxPriceAtomic) {
      throw new Error(
        `Requested price $${formatAtomicUsdc(amount)} exceeds POOLPROOF_MAX_PRICE_USDC ($${formatAtomicUsdc(this.maxPriceAtomic)})`
      );
    }
    if (this.spentAtomic + this.inFlightAtomic + amount > this.maxSessionAtomic) {
      throw new Error(
        `Payment of $${formatAtomicUsdc(amount)} would exceed POOLPROOF_MAX_SESSION_USDC ($${formatAtomicUsdc(this.maxSessionAtomic)}; spent $${formatAtomicUsdc(this.spentAtomic)}, in-flight $${formatAtomicUsdc(this.inFlightAtomic)})`
      );
    }
    this.inFlightAtomic += amount;
    let closed = false;
    return {
      amountAtomic: amount,
      commit: () => {
        if (closed) return;
        closed = true;
        this.inFlightAtomic -= amount;
        this.spentAtomic += amount;
      },
      release: () => {
        if (closed) return;
        closed = true;
        this.inFlightAtomic -= amount;
      },
    };
  }

  snapshot() {
    return {
      spentAtomic: this.spentAtomic,
      inFlightAtomic: this.inFlightAtomic,
      maxPriceAtomic: this.maxPriceAtomic,
      maxSessionAtomic: this.maxSessionAtomic,
    };
  }
}

export function decodeBase64Json(raw) {
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const text = Buffer.from(raw.trim(), "base64").toString("utf8");
    const obj = JSON.parse(text);
    return obj && typeof obj === "object" ? obj : null;
  } catch {
    return null;
  }
}

/**
 * Parse and strictly validate an x402 v2 402 PaymentRequired response.
 * Prefers the canonical PAYMENT-REQUIRED header; falls back to JSON body only if v2.
 */
export function parsePaymentRequired(res, bodyText, allowedPayTo = null) {
  let pr = decodeBase64Json(res.headers.get("payment-required"));
  if (!pr || pr.x402Version !== 2) {
    try {
      const parsedBody = JSON.parse(bodyText || "{}");
      if (parsedBody && typeof parsedBody === "object" && parsedBody.x402Version === 2) {
        pr = parsedBody;
      }
    } catch {
      pr = null;
    }
  }
  if (!pr || pr.x402Version !== 2 || !Array.isArray(pr.accepts)) {
    throw new Error("Server returned HTTP 402 without a valid x402 v2 PaymentRequired object");
  }

  const accepted = pr.accepts.find(
    (entry) =>
      entry &&
      typeof entry === "object" &&
      entry.scheme === "exact" &&
      entry.network === BASE_CAIP2 &&
      typeof entry.asset === "string" &&
      entry.asset.toLowerCase() === USDC_BASE.toLowerCase()
  );
  if (!accepted) {
    throw new Error("No accepted Base USDC (eip155:8453 exact) payment option offered");
  }

  const amountStr = String(accepted.amount ?? "");
  if (!POSITIVE_INT_RE.test(amountStr) || BigInt(amountStr) <= 0n) {
    throw new Error("Invalid x402 v2 payment amount");
  }
  const payTo = String(accepted.payTo ?? "");
  if (!ETH_ADDR_RE.test(payTo)) {
    throw new Error("Invalid x402 v2 payTo address");
  }
  if (allowedPayTo && payTo.toLowerCase() !== allowedPayTo.toLowerCase()) {
    throw new Error(
      `Refusing to pay unexpected recipient ${payTo} (expected ${allowedPayTo})`
    );
  }
  const domainName = accepted.extra?.name;
  const domainVersion = accepted.extra?.version;
  if (domainName !== "USD Coin" || String(domainVersion) !== "2") {
    throw new Error("Unexpected USDC EIP-712 domain parameters in x402 v2 challenge");
  }

  return { pr, accepted, amountAtomic: BigInt(amountStr) };
}

let cachedPrivateKeyToAccount = null;
export async function loadAccount(privateKey) {
  if (!cachedPrivateKeyToAccount) {
    const mod = await import("viem/accounts");
    cachedPrivateKeyToAccount = mod.privateKeyToAccount;
  }
  return cachedPrivateKeyToAccount(privateKey);
}

/**
 * Build a base64 x402 v2 PAYMENT-SIGNATURE header signing EIP-3009 TransferWithAuthorization.
 */
export async function buildPaymentSignatureHeader(pr, accepted, account) {
  const nonce = `0x${crypto.randomBytes(32).toString("hex")}`;
  const now = Math.floor(Date.now() / 1000);
  const validAfter = now - 60;
  const maxTimeout = Number(accepted.maxTimeoutSeconds);
  const ttl = Number.isFinite(maxTimeout) ? Math.min(Math.max(30, Math.floor(maxTimeout)), 600) : 300;
  const validBefore = now + ttl;
  const value = BigInt(accepted.amount);

  const signature = await account.signTypedData({
    domain: {
      name: accepted.extra.name,
      version: String(accepted.extra.version),
      chainId: BASE_CHAIN_ID,
      verifyingContract: accepted.asset,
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
      from: account.address,
      to: accepted.payTo,
      value,
      validAfter: BigInt(validAfter),
      validBefore: BigInt(validBefore),
      nonce,
    },
  });

  const payload = {
    x402Version: 2,
    resource: pr.resource,
    accepted,
    payload: {
      signature,
      authorization: {
        from: account.address,
        to: accepted.payTo,
        value: String(accepted.amount),
        validAfter: String(validAfter),
        validBefore: String(validBefore),
        nonce,
      },
    },
  };
  if (pr.extensions && typeof pr.extensions === "object") {
    payload.extensions = pr.extensions;
  }
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
}

export function decodePaymentResponse(headerVal) {
  const obj = decodeBase64Json(headerVal);
  if (!obj) return null;
  return {
    success: typeof obj.success === "boolean" ? obj.success : null,
    transaction: typeof obj.transaction === "string" ? obj.transaction : null,
    network: typeof obj.network === "string" ? obj.network : null,
    payer: typeof obj.payer === "string" ? obj.payer : null,
    errorReason: typeof obj.errorReason === "string" ? obj.errorReason : null,
  };
}
