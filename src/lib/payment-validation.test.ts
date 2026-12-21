import { describe, expect, it } from "vitest";
import { validatePaymentRequest } from "./payment-validation";

const idempotencyKey = "f1b3c0e0-c3e0-4dd2-9bcb-3a4b9daef100";

describe("monetization payment request validation", () => {
  it("accepts a mobile-money boost without accepting a client price", () => {
    expect(
      validatePaymentRequest({
        offer: "boost_7d",
        propertyId: "property-1",
        paymentMethod: "mobile_money",
        mobileMoneyProvider: "MPESA",
        phoneNumber: "+243 812 345 678",
        idempotencyKey,
        amount: 0.01,
      })
    ).toEqual({
      ok: true,
      value: {
        offer: "boost_7d",
        propertyId: "property-1",
        paymentMethod: "mobile_money",
        currency: "USD",
        mobileMoneyProvider: "MPESA",
        phoneNumber: "+243812345678",
        idempotencyKey,
      },
    });

  });

  it("allows Premium without selecting the optional boost property", () => {
    expect(
      validatePaymentRequest({
        offer: "premium",
        paymentMethod: "card",
        cardProvider: "VISA",
        phoneNumber: "+243 812 345 678",
        billingAddress: "12 avenue du Lac",
        idempotencyKey,
      }).ok
    ).toBe(true);
  });

  it("rejects a Mobile Money number that is not Congolese", () => {
    expect(
      validatePaymentRequest({
        offer: "boost_3d",
        propertyId: "property-1",
        paymentMethod: "mobile_money",
        mobileMoneyProvider: "AIRTEL",
        phoneNumber: "+33612345678",
        idempotencyKey,
      }).ok
    ).toBe(false);
  });

  it.each([
    [null],
    [{ offer: "unknown", paymentMethod: "card", idempotencyKey }],
    [{ offer: "boost_3d", paymentMethod: "card", idempotencyKey }],
    [{
      offer: "badge_blue",
      paymentMethod: "mobile_money",
      // Africell (préfixe 90) : opérateur non pris en charge par Getapay.
      phoneNumber: "243901234567",
      idempotencyKey,
    }],
    [{
      offer: "premium",
      propertyId: "home-1",
      paymentMethod: "card",
      cardProvider: "VISA",
      phoneNumber: "243812345678",
      billingAddress: " ",
      idempotencyKey,
    }],
  ])("rejects incomplete or invalid payment instructions", (input) => {
    expect(validatePaymentRequest(input).ok).toBe(false);
  });
});
