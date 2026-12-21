import { describe, expect, it } from "vitest";
import {
  validateAgencyModeration,
  validateReportModeration,
} from "./admin-moderation-validation";

describe("admin moderation validation", () => {
  it("accepts known report actions", () => {
    expect(
      validateReportModeration({
        id: "report-1",
        action: "suspend_agency",
      })
    ).toEqual({
      ok: true,
      value: { id: "report-1", action: "suspend_agency" },
    });
  });

  it.each([
    [null],
    [{ id: "report-1", action: "delete_everything" }],
    [{ id: "", action: "dismiss" }],
  ])("rejects malformed report moderation actions", (input) => {
    expect(validateReportModeration(input).ok).toBe(false);
  });

  it("requires at least one boolean agency moderation field", () => {
    expect(validateAgencyModeration({ id: "agency-1", isSuspended: true })).toEqual({
      ok: true,
      value: { id: "agency-1", isVerified: undefined, isSuspended: true },
    });
    expect(validateAgencyModeration({ id: "agency-1", isSuspended: "yes" }).ok).toBe(false);
    expect(validateAgencyModeration({ id: "agency-1" }).ok).toBe(false);
  });
});
