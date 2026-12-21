import { describe, expect, it } from "vitest";
import { validateNewReport } from "./report-validation";

const validReport = {
  propertyId: "property-1",
  agencyId: "agency-1",
  reason: "fraud",
};

describe("report input validation", () => {
  it("normalizes optional reporter details", () => {
    expect(
      validateNewReport({
        ...validReport,
        reporterName: "  Alice  ",
        details: "  Annonce dupliquée  ",
      })
    ).toEqual({
      ok: true,
      value: {
        ...validReport,
        reporterName: "Alice",
        details: "Annonce dupliquée",
      },
    });
  });

  it.each([
    [{ ...validReport, reason: "unknown" }],
    [{ ...validReport, details: "x".repeat(2001) }],
    [{ ...validReport, reporterName: "x".repeat(121) }],
    [{ ...validReport, agencyId: { id: "agency-1" } }],
    [null],
    [[]],
  ])("rejects malformed or oversized reports", (input) => {
    expect(validateNewReport(input).ok).toBe(false);
  });
});
