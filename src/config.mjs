export const DEFAULT_BASE_URL = "https://poolproof.ru";
export const BASE_CHAIN_ID = 8453;
export const BASE_CAIP2 = "eip155:8453";
export const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
export const OFFICIAL_PAY_TO = "0x11Efa031D56316bD63720d172f9d5c1448e9a21F";

export const DEFAULT_MAX_PRICE_USDC = "0.025";
export const DEFAULT_MAX_SESSION_USDC = "0.50";
export const DEFAULT_TIMEOUT_MS = 30000;
export const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const SECP256K1_N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;

const DECIMAL_RE = /^\d+(?:\.\d{1,6})?$/;
const PRIV_KEY_RE = /^(?:0x)?([0-9a-fA-F]{64})$/;
const ETH_ADDR_RE = /^0x[0-9a-fA-F]{40}$/;
const LOCAL_HTTP_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const VALID_MODES = new Set(["auto", "paid", "free"]);

/**
 * Convert a decimal USDC string (up to 6 fraction digits) to atomic BigInt units.
 * Throws on non-positive or malformed input without floating-point rounding.
 */
export function parseUsdcToAtomic(raw, label = "amount") {
  const s = String(raw ?? "").trim();
  if (!DECIMAL_RE.test(s)) {
    throw new Error(`Invalid ${label}: expected positive decimal USDC amount with up to 6 decimals`);
  }
  const [whole, frac = ""] = s.split(".");
  const padded = frac.padEnd(6, "0");
  const atomic = BigInt(whole) * 1_000_000n + BigInt(padded);
  if (atomic <= 0n) {
    throw new Error(`Invalid ${label}: must be greater than zero`);
  }
  return atomic;
}

export function formatAtomicUsdc(atomic) {
  const v = BigInt(atomic);
  const whole = v / 1_000_000n;
  const frac = (v % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : `${whole}`;
}

export function normalizeBaseUrl(raw) {
  const s = String(raw ?? DEFAULT_BASE_URL).trim();
  let parsed;
  try {
    parsed = new URL(s);
  } catch {
    throw new Error("Invalid POOLPROOF_BASE_URL: malformed URL");
  }
  if (parsed.username || parsed.password) {
    throw new Error("Invalid POOLPROOF_BASE_URL: userinfo is not allowed");
  }
  const isHttps = parsed.protocol === "https:";
  const isLocalHttp = parsed.protocol === "http:" && LOCAL_HTTP_HOSTS.has(parsed.hostname.toLowerCase());
  if (!isHttps && !isLocalHttp) {
    throw new Error("Invalid POOLPROOF_BASE_URL: https:// is required (http:// allowed only on localhost/loopback)");
  }
  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, "");
}

/**
 * Validate and normalize an EVM private key without ever echoing key material in errors.
 */
export function normalizePrivateKey(raw) {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  const m = PRIV_KEY_RE.exec(s);
  if (!m) {
    throw new Error("Invalid POOLPROOF_EVM_PRIVATE_KEY: expected 64 hex characters (optional 0x prefix)");
  }
  const scalar = BigInt(`0x${m[1]}`);
  if (scalar <= 0n || scalar >= SECP256K1_N) {
    throw new Error("Invalid POOLPROOF_EVM_PRIVATE_KEY: key is out of valid secp256k1 range");
  }
  return `0x${m[1]}`;
}

export function normalizeAllowedPayTo(raw) {
  if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
    const s = String(raw).trim();
    if (!ETH_ADDR_RE.test(s)) {
      throw new Error("Invalid POOLPROOF_ALLOWED_PAY_TO: expected 0x-prefixed 40-hex Ethereum address");
    }
    return s;
  }
  return OFFICIAL_PAY_TO;
}

export function loadConfig(env = process.env) {
  const baseUrl = normalizeBaseUrl(env.POOLPROOF_BASE_URL || DEFAULT_BASE_URL);
  const paymentMode = String(env.POOLPROOF_PAYMENT_MODE || "auto").trim().toLowerCase();
  if (!VALID_MODES.has(paymentMode)) {
    throw new Error("Invalid POOLPROOF_PAYMENT_MODE: expected auto, paid, or free");
  }
  const privateKey = normalizePrivateKey(env.POOLPROOF_EVM_PRIVATE_KEY);
  const maxPriceAtomic = parseUsdcToAtomic(
    env.POOLPROOF_MAX_PRICE_USDC || DEFAULT_MAX_PRICE_USDC,
    "POOLPROOF_MAX_PRICE_USDC"
  );
  const maxSessionAtomic = parseUsdcToAtomic(
    env.POOLPROOF_MAX_SESSION_USDC || DEFAULT_MAX_SESSION_USDC,
    "POOLPROOF_MAX_SESSION_USDC"
  );
  const allowedPayTo = normalizeAllowedPayTo(env.POOLPROOF_ALLOWED_PAY_TO);
  let timeoutMs = DEFAULT_TIMEOUT_MS;
  if (env.POOLPROOF_TIMEOUT_MS !== undefined && String(env.POOLPROOF_TIMEOUT_MS).trim() !== "") {
    const n = Number(env.POOLPROOF_TIMEOUT_MS);
    if (!Number.isFinite(n)) {
      throw new Error("Invalid POOLPROOF_TIMEOUT_MS: expected numeric milliseconds");
    }
    timeoutMs = Math.max(5000, Math.min(120000, Math.floor(n)));
  }

  return {
    baseUrl,
    paymentMode,
    privateKey,
    maxPriceAtomic,
    maxSessionAtomic,
    allowedPayTo,
    timeoutMs,
    maxResponseBytes: MAX_RESPONSE_BYTES,
  };
}
