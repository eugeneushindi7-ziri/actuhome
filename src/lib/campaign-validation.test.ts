import { describe, expect, it } from "vitest";
import {
  validateCampaignStatusUpdate,
  validateNewCampaign,
} from "./campaign-validation";

const validCampaign = {
  agencyId: "agency-1",
  targetType: "property",
  propertyId: "property-1",
  durationDays: 7,
  budgetAmount: 12000,
};

describe("campaign validation", () => {
  it("applies safe optional defaults while accepting a valid draft", () => {
    expect(validateNewCampaign(validCampaign)).toEqual({
      ok: true,
      value: {
        ...validCampaign,
        objective: "whatsapp_clicks",
        targetCity: "Toutes les villes",
        targetPropertyType: "all",
        budgetTier: "Tous budgets",
        paymentMethod: "mobile_money",
        paymentOperator: undefined,
      },
    });
  });

  it.each([
    [{ ...validCampaign, targetType: "story", storyId: undefined }],
    [{ ...validCampaign, storyId: "story-1" }],
    [{ ...validCampaign, durationDays: 5 }],
    [{ ...validCampaign, budgetAmount: "12000" }],
    [{ ...validCampaign, budgetAmount: 12.5 }],
    [{ ...validCampaign, budgetAmount: Number.MAX_SAFE_INTEGER + 1 }],
    [{ ...validCampaign, targetPropertyType: "not-a-property-type" }],
    [{ ...validCampaign, objective: "unknown" }],
    [null],
  ])("rejects malformed or out-of-range campaign details", (input) => {
    expect(validateNewCampaign(input).ok).toBe(false);
  });

  it("validates campaign status updates without coercing ids", () => {
    expect(validateCampaignStatusUpdate({ id: 12, status: "active" }).ok).toBe(false);
    expect(validateCampaignStatusUpdate({ id: "campaign-1", status: "active" })).toEqual({
      ok: true,
      id: "campaign-1",
      status: "active",
    });
  });
});
