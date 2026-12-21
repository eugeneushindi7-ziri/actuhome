import { describe, expect, it } from "vitest";
import { createInitialSeedData } from "./seed-data";

describe("local demo seed data", () => {
  const data = createInitialSeedData();

  it("does not present demo seller profiles as verified or rated", () => {
    expect(
      data.users.every(
        (user) => !user.emailVerified && !user.whatsappVerified
      )
    ).toBe(true);
    expect(data.agencies.every((agency) => !agency.isVerified)).toBe(true);
    expect(
      data.agencies.every(
        (agency) =>
          agency.verificationStatus === "none" && agency.reactivityScore === 0
      )
    ).toBe(true);
    expect(data.reviews).toHaveLength(0);
    expect(data.verificationRequests).toHaveLength(0);
  });

  it("starts demo engagement and paid campaigns without invented metrics", () => {
    expect(
      data.properties.every(
        (property) =>
          !property.isSponsored &&
          property.viewsCount === 0 &&
          property.whatsappClicksCount === 0 &&
          property.favoritesCount === 0
      )
    ).toBe(true);
    expect(
      data.stories.every(
        (story) =>
          !story.isSponsored &&
          story.viewsCount === 0 &&
          story.whatsappClicksCount === 0
      )
    ).toBe(true);
    expect(
      data.adCampaigns.every(
        (campaign) =>
          campaign.status === "paused" &&
          campaign.budgetAmount === 0 &&
          campaign.impressions === 0 &&
          campaign.detailClicks === 0 &&
          campaign.whatsappClicks === 0
      )
    ).toBe(true);
  });
});
