import type { AdCampaign } from "../types/actuhome";

export function isCampaignPaymentConfirmed(campaign: AdCampaign): boolean {
  return campaign.paymentStatus === "paid";
}

export function getConfirmedCampaignBudget(
  campaigns: readonly AdCampaign[]
): number {
  return campaigns.reduce(
    (total, campaign) =>
      total +
      (isCampaignPaymentConfirmed(campaign) ? campaign.budgetAmount : 0),
    0
  );
}
