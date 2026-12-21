import { describe, expect, it } from "vitest";
import {
  validateLoginInput,
  validateProfileUpdateInput,
  validateRegistrationInput,
} from "./auth-input-validation";

describe("authentication input validation", () => {
  it("accepts a login, bounds guest favorites, and preserves opt-in remember", () => {
    const favorites = Array.from({ length: 110 }, (_, index) => `property-${index}`);
    const result = validateLoginInput({
      identifier: " user@example.com ",
      password: "a secure password",
      remember: true,
      guestFavorites: [...favorites, 42, "x".repeat(129)],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.identifier).toBe("user@example.com");
      expect(result.value.guestFavorites).toHaveLength(100);
      expect(result.value.remember).toBe(true);
    }
  });

  it.each([
    [null],
    [{ identifier: "user@example.com", password: "x".repeat(257) }],
    [{ identifier: "x".repeat(255), password: "valid password" }],
    [{ demoUserId: 7 }],
  ])("rejects malformed or oversized login fields", (input) => {
    expect(validateLoginInput(input).ok).toBe(false);
  });

  it("validates the public registration roles and seller-only profile fields", () => {
    expect(
      validateRegistrationInput({
        email: "  USER@example.com ",
        fullName: "  Ada Example ",
        password: "a secure password",
        role: "seller",
        city: "Kinshasa",
        phoneWhatsapp: "+243 812 345 678",
        agencyName: "Maison Actu",
      })
    ).toEqual({
      ok: true,
      value: {
        email: "user@example.com",
        fullName: "Ada Example",
        password: "a secure password",
        role: "seller",
        city: "Kinshasa",
        phoneWhatsapp: "243812345678",
        agencyName: "Maison Actu",
        neighborhood: undefined,
      },
    });
  });

  it.each([
    [null],
    [{ email: "not-an-email", fullName: "Ada", password: "a secure password" }],
    [{ email: "ada@example.com", fullName: "Ada", password: "x".repeat(257) }],
    [{ email: "ada@example.com", fullName: "Ada", password: "a secure password", role: "admin" }],
    [{
      email: "ada@example.com",
      fullName: "Ada",
      password: "a secure password",
      role: "agency",
      city: "Kinshasa",
      phoneWhatsapp: "243812345678",
      agencyName: "A".repeat(101),
    }],
    [{
      email: "ada@example.com",
      fullName: "Ada",
      password: "a secure password",
      phoneWhatsapp: "not-a-phone",
    }],
  ])("rejects malformed or privileged registration payloads", (input) => {
    expect(validateRegistrationInput(input).ok).toBe(false);
  });

  it("bounds profile edits and accepts an explicit phone-number removal", () => {
    expect(
      validateProfileUpdateInput({
        fullName: " Ada ",
        city: "Kinshasa",
        phoneWhatsapp: "",
      })
    ).toEqual({
      ok: true,
      value: {
        fullName: "Ada",
        city: "Kinshasa",
        phoneWhatsapp: "",
        newPassword: undefined,
      },
    });
  });

  it.each([
    [null],
    [{}],
    [{ newPassword: "short" }],
    [{ newPassword: "x".repeat(257) }],
    [{ phoneWhatsapp: "not-a-phone" }],
    [{ fullName: " " }],
  ])("rejects invalid profile update fields", (input) => {
    expect(validateProfileUpdateInput(input).ok).toBe(false);
  });
});
