import { describe, expect, it } from "vitest";
import { validateNewAgency } from "./agency-validation";

const validAgency = {
  name: "Agence ActuHome",
  city: "Kinshasa",
  whatsappNumber: "+243 812 345 678",
};

describe("agency profile validation", () => {
  it("normalizes the WhatsApp number and applies safe defaults", () => {
    expect(validateNewAgency(validAgency)).toEqual({
      ok: true,
      value: {
        ...validAgency,
        whatsappNumber: "243812345678",
        accountType: "individual",
        neighborhood: "Centre",
        bio: "Nouveau compte vendeur ActuHome.",
      },
    });
  });

  it.each([
    [{ ...validAgency, name: " " }],
    [{ ...validAgency, city: "x".repeat(81) }],
    [{ ...validAgency, whatsappNumber: "123" }],
    [{ ...validAgency, accountType: "admin" }],
    [{ ...validAgency, bio: "x".repeat(1001) }],
    [null],
  ])("rejects malformed or oversized agency details", (input) => {
    expect(validateNewAgency(input).ok).toBe(false);
  });
});
