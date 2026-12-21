import crypto from "crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createGetapayCharge,
  getGetapayConfig,
  getGetapayReturnOrigin,
  isTrustedGetapayCheckoutUrl,
  normalizeDrcMobileNumber,
  normalizeInternationalPhone,
  verifyGetapayWebhookSignature,
} from "./getapay";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Getapay webhook and redirect security", () => {
  it("verifies the raw-body HMAC and rejects stale or altered callbacks", () => {
    const secret = "test-webhook-secret";
    const timestamp = "1797080031";
    const rawBody = '{"event":"payment.completed","reference":"AH-123"}';
    const signature = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}.${rawBody}`)
      .digest("hex");

    expect(
      verifyGetapayWebhookSignature({
        rawBody,
        timestamp,
        signature,
        secret,
        nowSeconds: Number(timestamp),
      })
    ).toBe(true);
    expect(
      verifyGetapayWebhookSignature({
        rawBody: `${rawBody} `,
        timestamp,
        signature,
        secret,
        nowSeconds: Number(timestamp),
      })
    ).toBe(false);
    expect(
      verifyGetapayWebhookSignature({
        rawBody,
        timestamp,
        signature,
        secret,
        nowSeconds: Number(timestamp) + 301,
      })
    ).toBe(false);
  });

  it("only allows HTTPS payment pages hosted by Getapay", () => {
    expect(isTrustedGetapayCheckoutUrl("https://pay.getapay.cash/session/1")).toBe(true);
    expect(isTrustedGetapayCheckoutUrl("http://pay.getapay.cash/session/1")).toBe(false);
    expect(isTrustedGetapayCheckoutUrl("https://getapay.cash.attacker.example/")).toBe(false);
  });

  it("requires a public HTTPS return origin in production", () => {
    expect(getGetapayReturnOrigin(undefined, true)).toBeNull();
    expect(getGetapayReturnOrigin("http://actuhome.example", true)).toBeNull();
    expect(getGetapayReturnOrigin("https://localhost:3000", true)).toBeNull();
    expect(getGetapayReturnOrigin("https://actuhome.example", true)?.origin).toBe(
      "https://actuhome.example"
    );
  });

  it("allows localhost HTTP only in development", () => {
    expect(getGetapayReturnOrigin(undefined, false)?.origin).toBe(
      "http://localhost:3000"
    );
    expect(getGetapayReturnOrigin("http://example.com", false)).toBeNull();
  });

  it("rejects a webhook signature value where the shared secret is required", () => {
    vi.stubEnv("GETAPAY_API_KEY", "gp_sk_live_test-key");
    vi.stubEnv("GETAPAY_WEBHOOK_SECRET", "whsec_test-secret");
    expect(getGetapayConfig()).not.toBeNull();

    vi.stubEnv(
      "GETAPAY_WEBHOOK_SECRET",
      "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    );
    expect(getGetapayConfig()).toBeNull();

    vi.stubEnv("GETAPAY_WEBHOOK_SECRET", "e0a6488913f58132b652e17c28d626227adad167");
    expect(getGetapayConfig()).not.toBeNull();

    vi.stubEnv("GETAPAY_WEBHOOK_SECRET", "court");
    expect(getGetapayConfig()).toBeNull();

    vi.stubEnv("GETAPAY_WEBHOOK_SECRET", "whsec_test-secret");
    vi.stubEnv("GETAPAY_API_KEY", "pk_public_key");
    expect(getGetapayConfig()).toBeNull();
  });

  it("normalises Congolese Mobile Money numbers to +243", () => {
    expect(normalizeDrcMobileNumber("0812345678")).toBe("+243812345678");
    expect(normalizeDrcMobileNumber("812345678")).toBe("+243812345678");
    expect(normalizeDrcMobileNumber("+243 81 234 5678")).toBe("+243812345678");
    expect(normalizeDrcMobileNumber("00243991234567")).toBe("+243991234567");
    expect(normalizeDrcMobileNumber("+33612345678")).toBeNull();
    expect(normalizeDrcMobileNumber("12345")).toBeNull();
    expect(normalizeInternationalPhone("+33 6 12 34 56 78")).toBe("+33612345678");
    expect(normalizeInternationalPhone("0812345678")).toBe("+243812345678");
  });

  it("uses Getapay's documented Mobile Money request and response fields", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "tx_test",
          reference: "AH-test",
          status: "pending",
          payment_url: "https://pay.getapay.cash/session",
          provider_id: "provider-test",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await createGetapayCharge("test-secret", {
      amount: 1,
      currency: "USD",
      country: "COD",
      provider: "MPESA",
      phone_number: "+243810000000",
      reference: "AH-test",
      customer_name: "Test User",
      customer_email: "test@example.com",
      customer_message: "ActuHome test",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.getapay.cash/api/v1/charges/mobile-money",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer test-secret",
        }),
      })
    );
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody).toMatchObject({
      country: "COD",
      phone_number: "+243810000000",
      customer_name: "Test User",
      customer_email: "test@example.com",
    });
    expect(requestBody.customer_message.length).toBeLessThanOrEqual(22);
    expect(result.response.payment_url).toBe(
      "https://pay.getapay.cash/session"
    );
    expect(result.response.provider_id).toBe("provider-test");
  });

  it("uses Getapay's documented Card request field names", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: "tx_test",
          reference: "AH-test",
          status: "pending",
          payment_url: "https://pay.getapay.cash/session",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    await createGetapayCharge("test-secret", {
      amount: 3,
      currency: "USD",
      card_provider: "VISA",
      customer_name: "Test User",
      customer_email: "test@example.com",
      customer_phone: "+243810000000",
      customer_address: "1 Test Street",
      customer_city: "Kinshasa",
      reference: "AH-test",
      return_url: "https://actuhome.example/paiement/retour?reference=AH-test",
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.getapay.cash/api/v1/charges/card",
      expect.objectContaining({ method: "POST" })
    );
    const requestBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body));
    expect(requestBody).toMatchObject({
      card_provider: "VISA",
      customer_phone: "+243810000000",
      customer_address: "1 Test Street",
      customer_city: "Kinshasa",
      return_url:
        "https://actuhome.example/paiement/retour?reference=AH-test",
    });
    expect(requestBody).not.toHaveProperty("cardprovider");
  });
});

describe("classifyGetapayStatus", () => {
  it("maps final Getapay statuses", async () => {
    const { classifyGetapayStatus } = await import("./getapay");
    expect(classifyGetapayStatus("completed")).toBe("paid");
    expect(classifyGetapayStatus("failed")).toBe("failed");
    expect(classifyGetapayStatus("expired")).toBe("failed");
    expect(classifyGetapayStatus("cancelled")).toBe("cancelled");
    expect(classifyGetapayStatus("canceled")).toBe("cancelled");
  });
  it("keeps pending or unknown statuses open", async () => {
    const { classifyGetapayStatus } = await import("./getapay");
    expect(classifyGetapayStatus("pending")).toBeNull();
    expect(classifyGetapayStatus("processing")).toBeNull();
    expect(classifyGetapayStatus(undefined)).toBeNull();
  });
});
