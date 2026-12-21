import { describe, expect, it } from "vitest";
import {
  getConfirmedCampaignBudget,
  isCampaignPaymentConfirmed,
} from "./campaign-finances";

const campaign = {
  id: "campaign-1",
  agencyId: "agency-1",
  targetType: "property" as const,
  objective: "views" as const,
  targetCity: "Kinshasa",
  budgetTier: "Tous budgets",
  durationDays: 7 as const,
  budgetAmount: 100,
  paymentMethod: "card" as const,
  status: "active" as const,
  impressions: 0,
  detailClicks: 0,
  whatsappClicks: 0,
  startsAt: "2026-01-01T00:00:00.000Z",
  endsAt: "2026-01-08T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("campaign payment totals", () => {
  it("does not count pending or unspecified campaign budgets as paid", () => {
    expect(
      getConfirmedCampaignBudget([
        campaign,
        { ...campaign, id: "campaign-2", paymentStatus: "pending" },
      ])
    ).toBe(0);
    expect(isCampaignPaymentConfirmed(campaign)).toBe(false);
  });

  it("counts only campaigns with a confirmed payment", () => {
    expect(
      getConfirmedCampaignBudget([
        { ...campaign, paymentStatus: "paid" },
        { ...campaign, id: "campaign-2", paymentStatus: "failed" },
      ])
    ).toBe(100);
    expect(
      isCampaignPaymentConfirmed({
        ...campaign,
        paymentStatus: "paid",
      })
    ).toBe(true);
  });
});
