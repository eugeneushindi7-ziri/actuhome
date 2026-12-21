import { describe, expect, it } from "vitest";
import {
  validateNewVerification,
  validateVerificationDecision,
} from "./verification-validation";

const validVerification = {
  agencyId: "agency-1",
  idDocumentName: "identity.pdf",
  addressProofName: "address.pdf",
};

describe("verification request validation", () => {
  it("accepts required document names and leaves optional details empty", () => {
    expect(validateNewVerification(validVerification)).toEqual({
      ok: true,
      value: validVerification,
    });
  });

  it.each([
    [{ ...validVerification, idDocumentName: " " }],
    [{ ...validVerification, registryDocumentName: 42 }],
    [{ ...validVerification, registrationNumber: "x".repeat(101) }],
    [{ ...validVerification, notes: "x".repeat(1001) }],
    [null],
  ])("rejects malformed or oversized verification details", (input) => {
    expect(validateNewVerification(input).ok).toBe(false);
  });

  it("validates moderation decisions and bounds the rejection reason", () => {
    expect(
      validateVerificationDecision({
        id: "request-1",
        decision: "rejected",
        rejectionReason: "Documents incomplets.",
      })
    ).toEqual({
      ok: true,
      id: "request-1",
      decision: "rejected",
      rejectionReason: "Documents incomplets.",
    });
    expect(
      validateVerificationDecision({
        id: "request-1",
        decision: "rejected",
        rejectionReason: "x".repeat(501),
      }).ok
    ).toBe(false);
    expect(
      validateVerificationDecision({
        id: "request-1",
        decision: "rejected",
        rejectionReason: " ",
      }).ok
    ).toBe(false);
  });
});
