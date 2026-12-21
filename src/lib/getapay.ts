import crypto from "crypto";

const GETAPAY_API_BASE = "https://api.getapay.cash/api/v1";
const WEBHOOK_TOLERANCE_SECONDS = 300;

export type GetapayMobileMoneyProvider = "MPESA" | "AIRTEL" | "ORANGE";

export type GetapayChargeRequest =
  | {
      amount: number;
      currency: "USD" | "CDF";
      country: "COD";
      provider: GetapayMobileMoneyProvider;
      phone_number: string;
      reference: string;
      customer_name: string;
      customer_email: string;
      customer_message: string;
    }
  | {
      amount: number;
      currency: "USD";
      card_provider: "VISA" | "MASTERCARD";
      customer_name: string;
      customer_email: string;
      customer_phone: string;
      customer_address: string;
      customer_city: string;
      reference: string;
      return_url: string;
    };

export type GetapayChargeResult = {
  id?: string;
  reference?: string;
  status?: string;
  payment_url?: string;
  provider_id?: string;
  error?: { message?: string };
};

export function getGetapayConfig():
  | { apiKey: string; webhookSecret: string }
  | null {
  const apiKey = process.env.GETAPAY_API_KEY?.trim();
  const webhookSecret = process.env.GETAPAY_WEBHOOK_SECRET?.trim();
  return apiKey?.startsWith("gp_sk_") && isPlausibleWebhookSecret(webhookSecret)
    ? { apiKey, webhookSecret: webhookSecret! }
    : null;
}

/**
 * Getapay délivre le secret de signature soit avec le préfixe `whsec_`, soit
 * sous forme de chaîne hexadécimale brute. On refuse en revanche une valeur de
 * 64 caractères hexadécimaux : c'est la forme d'une signature HMAC-SHA256
 * d'événement, copiée par erreur à la place du secret partagé.
 */
export function isPlausibleWebhookSecret(value: string | undefined): boolean {
  if (!value) return false;
  if (value.startsWith("whsec_")) return value.length > "whsec_".length + 8;
  if (/^(sha256=)?[\da-f]{64}$/i.test(value)) return false;
  return value.length >= 24 && /^[\w-]+$/.test(value);
}

/**
 * Normalise un numéro Mobile Money congolais au format international
 * `+243XXXXXXXXX`. Accepte 0812345678, 812345678, 243812345678 et +243 81 234 5678.
 */
export function normalizeDrcMobileNumber(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00243")) digits = digits.slice(5);
  else if (digits.startsWith("243")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return /^[89]\d{8}$/.test(digits) ? `+243${digits}` : null;
}

/** Normalise un numéro international quelconque (paiement carte). */
export function normalizeInternationalPhone(value: string): string | null {
  const drc = normalizeDrcMobileNumber(value);
  if (drc) return drc;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.length >= 8 && digits.length <= 15 && !digits.startsWith("0")
    ? `+${digits}`
    : null;
}

export function getGetapayReturnOrigin(
  value: string | undefined,
  isProduction: boolean
): URL | null {
  const configured = value?.trim();
  if (isProduction && !configured) return null;

  try {
    const origin = new URL(configured || "http://localhost:3000");
    const isLoopback = ["localhost", "127.0.0.1", "::1"].includes(
      origin.hostname.replace(/^\[|\]$/g, "").toLowerCase()
    );
    if (
      origin.username ||
      origin.password ||
      (isProduction && isLoopback) ||
      (origin.protocol !== "https:" &&
        !(origin.protocol === "http:" && isLoopback && !isProduction))
    ) {
      return null;
    }
    return origin;
  } catch {
    return null;
  }
}

export async function createGetapayCharge(
  apiKey: string,
  request: GetapayChargeRequest
): Promise<{ response: GetapayChargeResult; ok: boolean; status: number }> {
  const endpoint =
    "card_provider" in request
      ? `${GETAPAY_API_BASE}/charges/card`
      : `${GETAPAY_API_BASE}/charges/mobile-money`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  let result: GetapayChargeResult;
  try {
    const parsed: unknown = await response.json();
    result =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as GetapayChargeResult)
        : {};
  } catch {
    result = {};
  }
  return { response: result, ok: response.ok, status: response.status };
}

export function verifyGetapayWebhookSignature(params: {
  rawBody: string;
  timestamp: string | null;
  signature: string | null;
  secret: string;
  nowSeconds?: number;
}): boolean {
  if (!params.timestamp || !params.signature || !/^\d{10}$/.test(params.timestamp)) {
    return false;
  }
  const timestamp = Number(params.timestamp);
  const nowSeconds = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (Math.abs(nowSeconds - timestamp) > WEBHOOK_TOLERANCE_SECONDS) {
    return false;
  }
  const expected = crypto
    .createHmac("sha256", params.secret)
    .update(`${params.timestamp}.${params.rawBody}`)
    .digest();
  const providedHex = params.signature.startsWith("sha256=")
    ? params.signature.slice(7)
    : params.signature;
  if (!/^[\da-f]{64}$/i.test(providedHex)) return false;
  const provided = Buffer.from(providedHex, "hex");
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

export function isTrustedGetapayCheckoutUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      (url.hostname === "getapay.cash" ||
        url.hostname.endsWith(".getapay.cash"))
    );
  } catch {
    return false;
  }
}

export type GetapayChargeStatus = {
  id?: string;
  reference?: string;
  status?: string;
  amount?: number;
  currency?: string;
  final?: boolean;
};

/** Issue d'un statut Getapay : null tant que la transaction n'est pas terminée. */
export function classifyGetapayStatus(
  status: string | undefined
): "paid" | "failed" | "cancelled" | null {
  const value = (status ?? "").toLowerCase();
  if (["completed", "complete", "success", "successful", "succeeded", "paid"].includes(value)) return "paid";
  if (["cancelled", "canceled", "cancel"].includes(value)) return "cancelled";
  if (["failed", "failure", "rejected", "declined", "expired", "error"].includes(value)) return "failed";
  return null;
}

/**
 * Lecture du statut réel d'une commande chez Getapay (GET /charges/{référence}).
 * Sert de filet de sécurité quand un webhook tarde ou se perd.
 */
export async function fetchGetapayCharge(
  apiKey: string,
  reference: string
): Promise<GetapayChargeStatus | null> {
  try {
    const response = await fetch(`${GETAPAY_API_BASE}/charges/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(8_000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const parsed: unknown = await response.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const charge = parsed as Record<string, unknown>;
    return {
      id: typeof charge.id === "string" ? charge.id : undefined,
      reference: typeof charge.reference === "string" ? charge.reference : undefined,
      status: typeof charge.status === "string" ? charge.status : undefined,
      amount: typeof charge.amount === "number" ? charge.amount : undefined,
      currency: typeof charge.currency === "string" ? charge.currency : undefined,
      final: typeof charge.final === "boolean" ? charge.final : undefined,
    };
  } catch {
    return null;
  }
}
