import { describe, expect, it } from "vitest";
import { detectDrcOperator, drcNationalNumber } from "./drc-operators";
import { validatePaymentRequest } from "./payment-validation";
import { formatOfferPrice, getOfferAmountMinor } from "./monetization";

const key = "0f8fad5b-d9cb-469f-a165-70867728950e";

describe("détection de l'opérateur Mobile Money", () => {
  it.each([
    ["0812345678", "MPESA"],
    ["+243 823 456 789", "MPESA"],
    ["243971234567", "AIRTEL"],
    ["0991234567", "AIRTEL"],
    ["0841234567", "ORANGE"],
    ["0891234567", "ORANGE"],
  ])("%s → %s", (phone, operator) => {
    expect(detectDrcOperator(phone)).toBe(operator);
  });

  it("refuse les numéros Africell ou incomplets", () => {
    expect(detectDrcOperator("0901234567")).toBeNull();
    expect(detectDrcOperator("08123")).toBeNull();
    expect(drcNationalNumber("00243812345678")).toBe("812345678");
  });
});

describe("paiement en USD ou en CDF", () => {
  it("déduit l'opérateur du numéro, sans choix de l'utilisateur", () => {
    const result = validatePaymentRequest({
      offer: "badge_blue",
      paymentMethod: "mobile_money",
      phoneNumber: "0971234567",
      currency: "CDF",
      idempotencyKey: key,
    });
    expect(result).toMatchObject({ ok: true, value: { mobileMoneyProvider: "AIRTEL", currency: "CDF" } });
  });

  it("refuse un numéro d'un opérateur non pris en charge", () => {
    const result = validatePaymentRequest({
      offer: "badge_blue",
      paymentMethod: "mobile_money",
      phoneNumber: "0901234567",
      idempotencyKey: key,
    });
    expect(result.ok).toBe(false);
  });

  it("garde la carte bancaire en USD", () => {
    const result = validatePaymentRequest({
      offer: "badge_blue",
      paymentMethod: "card",
      currency: "CDF",
      cardProvider: "VISA",
      phoneNumber: "0812345678",
      billingAddress: "Gombe, Kinshasa",
      idempotencyKey: key,
    });
    expect(result.ok).toBe(false);
  });

  it("calcule un prix CDF arrondi à la centaine supérieure", () => {
    const minor = getOfferAmountMinor("boost_3d", "CDF");
    expect(minor % 10_000).toBe(0);
    expect(minor).toBeGreaterThan(0);
    expect(getOfferAmountMinor("boost_3d", "USD")).toBe(100);
    expect(formatOfferPrice("boost_3d", "CDF")).toMatch(/FC$/);
  });
});
