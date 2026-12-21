import { describe, expect, it } from "vitest";
import {
  buildSponsoredFeed,
  matchesSponsoredFeedFilters,
  MONETIZATION_OFFERS,
  scoreSponsoredProperty,
} from "./monetization";
import type { Property } from "../types/actuhome";

function property(id: string, isSponsored = false, overrides: Partial<Property> = {}): Property {
  return {
    id,
    refCode: id,
    agencyId: "agency-1",
    title: id,
    description: "Description de l’annonce",
    transactionType: "vente",
    propertyType: "maison",
    price: 100,
    currency: "USD",
    pricePeriod: "total",
    surfaceM2: 100,
    rooms: 3,
    bedrooms: 2,
    bathrooms: 1,
    city: "Kinshasa",
    neighborhood: "Gombe",
    latitude: 0,
    longitude: 0,
    images: ["image.jpg"],
    features: [],
    status: "active",
    isSponsored,
    viewsCount: 0,
    whatsappClicksCount: 0,
    favoritesCount: 0,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

describe("monetization offers and sponsored feed", () => {
  it("uses the defined USD cent prices", () => {
    expect(Object.values(MONETIZATION_OFFERS).map((offer) => offer.amountCents)).toEqual([
      300, 100, 200, 400, 1000,
    ]);
  });

  it("reduces sponsored score for listings with more recent impressions", () => {
    expect(
      scoreSponsoredProperty(property("fresh", true, { sponsoredImpressionsToday: 0 }))
    ).toBeGreaterThan(
      scoreSponsoredProperty(property("seen", true, { sponsoredImpressionsToday: 20 }))
    );
  });

  it("applies every active sponsor filter before feed placement", () => {
    const listing = property("eligible", true, {
      neighborhood: "Gombe",
      transactionType: "location",
      propertyType: "appartement",
      price: 500,
    });
    const filters = {
      city: "Kinshasa",
      neighborhood: "Gombe",
      transactionType: "location" as const,
      propertyType: "appartement" as const,
      minPrice: 300,
      maxPrice: 700,
    };
    expect(matchesSponsoredFeedFilters(listing, filters)).toBe(true);
    expect(
      matchesSponsoredFeedFilters(listing, { ...filters, neighborhood: "Limete" })
    ).toBe(false);
    expect(
      matchesSponsoredFeedFilters(listing, { ...filters, maxPrice: 400 })
    ).toBe(false);
  });

  it("does not move remaining sponsors into non-slot positions when organic results run out", () => {
    const feed = buildSponsoredFeed(
      [property("sponsor-1", true), property("sponsor-2", true)],
      0,
      10
    );
    expect(feed.map((item) => item.id)).toEqual(["sponsor-1"]);
  });

  it("excludes already-seen items when ranking changes between pages", () => {
    const firstPageProperties = [
      property("sponsor-1", true, { sponsorshipWeight: 1.4 }),
      property("sponsor-2", true, { sponsorshipWeight: 1.0 }),
      ...Array.from({ length: 28 }, (_, index) => property(`organic-${index}`)),
    ];
    const firstPage = buildSponsoredFeed(firstPageProperties, 0, 12);
    const seenIds = new Set(firstPage.map((item) => item.id));
    const updatedRanking = firstPageProperties.map((item) =>
      item.id === "sponsor-2" ? { ...item, sponsorshipWeight: 2.0 } : item
    );
    const nextPage = buildSponsoredFeed(updatedRanking, 1, 12, seenIds);
    expect(nextPage).toHaveLength(12);
    expect(nextPage.some((item) => seenIds.has(item.id))).toBe(false);
  });

  it("injects only filtered listings at fixed positions and does not repeat on later pages", () => {
    const properties = [
      property("sponsor-1", true),
      ...Array.from({ length: 28 }, (_, index) => property(`organic-${index}`)),
      property("out-of-filter", true, { city: "Goma" }),
    ].filter((item) => item.city === "Kinshasa");

    const firstPage = buildSponsoredFeed(properties, 0, 12);
    const secondPage = buildSponsoredFeed(properties, 1, 12);

    expect(firstPage[0].id).toBe("sponsor-1");
    expect(firstPage.some((item) => item.id === "out-of-filter")).toBe(false);
    expect(new Set([...firstPage, ...secondPage].map((item) => item.id)).size).toBe(24);
    expect(firstPage.some((item) => secondPage.some((second) => second.id === item.id))).toBe(false);
  });
});
