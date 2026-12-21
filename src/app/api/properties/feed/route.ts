import { NextResponse } from "next/server";
import { buildSponsoredFeed, matchesSponsoredFeedFilters } from "@/lib/monetization";
import { pgRepo } from "@/lib/postgres-db";
import type { PropertyType, TransactionType } from "@/types/actuhome";

const PROPERTY_TYPES: PropertyType[] = [
  "maison",
  "appartement",
  "studio",
  "bureau",
  "terrain",
];
const TRANSACTION_TYPES: TransactionType[] = [
  "vente",
  "location",
  "colocation",
  "terrain",
];

function readOptionalNumber(value: string | null): number | undefined | null {
  if (value === null || value.trim() === "") return undefined;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const city = params.get("city")?.trim() || "all";
  const neighborhood = params.get("neighborhood")?.trim() || "all";
  const query = params.get("q")?.trim().toLowerCase() || "";
  const transactionType = params.get("transactionType") || "all";
  const propertyType = params.get("propertyType") || "all";
  const currency = params.get("currency") || "USD";
  const minPrice = readOptionalNumber(params.get("minPrice"));
  const maxPrice = readOptionalNumber(params.get("maxPrice"));
  const minSurface = readOptionalNumber(params.get("minSurface"));
  const minRooms = readOptionalNumber(params.get("minRooms"));
  const page = Number(params.get("page") || 0);
  const pageSize = Number(params.get("pageSize") || 24);
  const seenRaw = params.get("seen") || "";

  if (
    city.length > 100 ||
    neighborhood.length > 100 ||
    query.length > 120 ||
    !["all", ...TRANSACTION_TYPES].includes(transactionType) ||
    !["all", ...PROPERTY_TYPES].includes(propertyType) ||
    !["USD", "CDF"].includes(currency) ||
    minPrice === null ||
    maxPrice === null ||
    minSurface === null ||
    minRooms === null ||
    (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) ||
    !Number.isInteger(page) ||
    page < 0 ||
    page > 10000 ||
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 24 ||
    seenRaw.length > 16_000
  ) {
    return NextResponse.json({ error: "Filtres de recherche invalides." }, { status: 400 });
  }
  const seenIds = seenRaw
    ? new Set(
        seenRaw
          .split(",")
          .filter((id) => id.length > 0 && id.length <= 128)
      )
    : new Set<string>();
  const verifiedOnly = params.get("verifiedOnly") === "true";

  const [properties, agencies] = await Promise.all([
    pgRepo.listProperties(),
    pgRepo.listAgencies(),
  ]);
  const agenciesById = new Map(agencies.map((agency) => [agency.id, agency]));
  const strictFilters = {
    city,
    neighborhood,
    transactionType: transactionType as TransactionType | "all",
    propertyType: propertyType as PropertyType | "all",
    minPrice,
    maxPrice,
  };
  const filtered = properties.filter((property) => {
    const agency = agenciesById.get(property.agencyId);
    if (
      property.status !== "active" ||
      agency?.isSuspended ||
      !matchesSponsoredFeedFilters(property, strictFilters) ||
      property.currency !== currency ||
      (verifiedOnly && !agency?.isVerified) ||
      (minSurface !== undefined && property.surfaceM2 < minSurface) ||
      (minRooms !== undefined && property.rooms < minRooms)
    ) {
      return false;
    }
    if (!query) return true;
    const searchText =
      `${property.title} ${property.neighborhood} ${property.city} ` +
      `${property.refCode} ${agency?.name || ""}`;
    return searchText.toLowerCase().includes(query);
  });
  const allFeed = buildSponsoredFeed(filtered, 0, Math.max(1, filtered.length));
  const pageFeed = buildSponsoredFeed(filtered, page, pageSize, seenIds);
  const remainingFeedCount = seenIds.size
    ? allFeed.filter((property) => !seenIds.has(property.id)).length
    : Math.max(0, allFeed.length - page * pageSize);
  return NextResponse.json({
    properties: pageFeed,
    page,
    pageSize,
    totalMatches: filtered.length,
    hasMore: remainingFeedCount > pageFeed.length,
  });
}
