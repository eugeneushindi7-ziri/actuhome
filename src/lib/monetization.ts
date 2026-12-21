import type { Property, PropertyType, TransactionType } from "../types/actuhome";
import type { SiteSettings } from "./site-settings";

export const MONETIZATION_OFFERS = {
  badge_blue: { amountCents: 300, label: "Badge Bleu", durationDays: 30 },
  boost_3d: { amountCents: 100, label: "Boost 3 jours", durationDays: 3 },
  boost_7d: { amountCents: 200, label: "Boost 7 jours", durationDays: 7 },
  boost_14d: { amountCents: 400, label: "Boost 14 jours", durationDays: 14 },
  premium: { amountCents: 1000, label: "Premium", durationDays: 30 },
} as const;

export type MonetizationOffer = keyof typeof MONETIZATION_OFFERS;
export type MobileMoneyProvider = "MPESA" | "AIRTEL" | "ORANGE";

export type SponsoredFeedFilters = {
  city?: string;
  neighborhood?: string;
  propertyType?: PropertyType | "all";
  transactionType?: TransactionType | "all";
  minPrice?: number;
  maxPrice?: number;
};

const SPONSORED_POSITIONS = [0, 6, 14, 22] as const;

export function scoreSponsoredProperty(property: Property): number {
  const weight = property.sponsorshipWeight ?? 1;
  const photoQuality = Math.min(property.images.length / 10, 0.5);
  const descriptionQuality = Math.min(property.description.trim().length / 2000, 0.3);
  const quality = 1 + photoQuality + descriptionQuality;
  const impressions = Math.max(0, property.sponsoredImpressionsToday ?? 0);
  const rotation = 1 / (1 + impressions * 0.05);
  return weight * quality * rotation;
}

export function matchesSponsoredFeedFilters(
  property: Property,
  filters: SponsoredFeedFilters
): boolean {
  if (filters.city && filters.city !== "all" && property.city !== filters.city) {
    return false;
  }
  if (
    filters.neighborhood &&
    filters.neighborhood !== "all" &&
    property.neighborhood !== filters.neighborhood
  ) {
    return false;
  }
  if (
    filters.propertyType &&
    filters.propertyType !== "all" &&
    property.propertyType !== filters.propertyType
  ) {
    return false;
  }
  if (
    filters.transactionType &&
    filters.transactionType !== "all" &&
    property.transactionType !== filters.transactionType
  ) {
    return false;
  }
  if (filters.minPrice !== undefined && property.price < filters.minPrice) {
    return false;
  }
  if (filters.maxPrice !== undefined && property.price > filters.maxPrice) {
    return false;
  }
  return true;
}

export function buildSponsoredFeed(
  filteredProperties: Property[],
  page = 0,
  pageSize = 24,
  seenPropertyIds: ReadonlySet<string> = new Set()
): Property[] {
  const sponsored = filteredProperties
    .filter((property) => property.isSponsored)
    .sort((left, right) => scoreSponsoredProperty(right) - scoreSponsoredProperty(left));
  const organic = filteredProperties
    .filter((property) => !property.isSponsored)
    .sort(
      (left, right) =>
        Number(right.sponsorshipWeight ?? 0) - Number(left.sponsorshipWeight ?? 0) ||
        new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
    );
  const sponsoredIds = new Set(sponsored.map((property) => property.id));
  const remainingOrganic = organic.filter((property) => !sponsoredIds.has(property.id));
  const feed: Property[] = [];
  let organicIndex = 0;
  let sponsoredIndex = 0;

  while (organicIndex < remainingOrganic.length || sponsoredIndex < sponsored.length) {
    const position = feed.length;
    if (
      sponsoredIndex < sponsored.length &&
      SPONSORED_POSITIONS.includes(position as (typeof SPONSORED_POSITIONS)[number])
    ) {
      feed.push(sponsored[sponsoredIndex++]);
    } else if (organicIndex < remainingOrganic.length) {
      feed.push(remainingOrganic[organicIndex++]);
    } else {
      break;
    }
  }

  const unseenFeed = seenPropertyIds.size
    ? feed.filter((property) => !seenPropertyIds.has(property.id))
    : feed;
  const start = seenPropertyIds.size
    ? 0
    : Math.max(0, page) * Math.max(1, pageSize);
  return unseenFeed.slice(start, start + Math.max(1, pageSize));
}

export type PaymentCurrency = "USD" | "CDF";

/** Réglages de prix : ceux définis par l’administration (voir site-settings). */
export type PricingConfig = Pick<SiteSettings["pricing"], "pricesUsdCents" | "cdfPerUsd" | "promotion">;

/**
 * Taux de conversion USD → CDF utilisé pour afficher et facturer les offres en francs
 * congolais. Réglable depuis l’espace administrateur ; 2 400 FC pour 1 $ par défaut.
 */
export function getCdfPerUsd(pricing?: PricingConfig): number {
  if (pricing) return pricing.cdfPerUsd;
  const configured = Number(process.env.NEXT_PUBLIC_CDF_PER_USD);
  return Number.isFinite(configured) && configured >= 100 ? configured : 2400;
}

/** Prix de base (avant promotion) d’une offre, en centimes de dollar. */
export function getOfferBaseUsdCents(offer: MonetizationOffer, pricing?: PricingConfig): number {
  return pricing?.pricesUsdCents[offer] ?? MONETIZATION_OFFERS[offer].amountCents;
}

/** Réduction en cours (0 à 90 %), selon la promotion définie par l’administration. */
export function getPromotionPercent(pricing?: PricingConfig, now = Date.now()): number {
  const promo = pricing?.promotion;
  if (!promo?.enabled || promo.percent <= 0) return 0;
  if (promo.endsAt && new Date(promo.endsAt).getTime() <= now) return 0;
  return Math.min(90, promo.percent);
}

/** Prix final en centimes de dollar, promotion comprise (0,50 $ minimum). */
export function getOfferUsdCents(offer: MonetizationOffer, pricing?: PricingConfig, now = Date.now()): number {
  const base = getOfferBaseUsdCents(offer, pricing);
  const percent = getPromotionPercent(pricing, now);
  if (!percent) return base;
  return Math.max(50, Math.round((base * (100 - percent)) / 100));
}

/**
 * Montant d’une offre dans la devise choisie, en centimes (unités mineures).
 * En CDF, le prix est arrondi à la centaine de francs supérieure.
 */
export function getOfferAmountMinor(
  offer: MonetizationOffer,
  currency: PaymentCurrency,
  pricing?: PricingConfig,
  now = Date.now()
): number {
  const usdCents = getOfferUsdCents(offer, pricing, now);
  if (currency === "USD") return usdCents;
  const francs = Math.ceil(((usdCents / 100) * getCdfPerUsd(pricing)) / 100) * 100;
  return francs * 100;
}

export function formatOfferPrice(offer: MonetizationOffer, currency: PaymentCurrency, pricing?: PricingConfig): string {
  return formatMoneyMinor(getOfferAmountMinor(offer, currency, pricing), currency);
}

/** Prix d’origine (barré) quand une promotion est active, sinon null. */
export function formatOfferBasePrice(offer: MonetizationOffer, currency: PaymentCurrency, pricing?: PricingConfig): string | null {
  if (!getPromotionPercent(pricing)) return null;
  const base = getOfferBaseUsdCents(offer, pricing);
  if (currency === "USD") return formatMoneyMinor(base, "USD");
  const francs = Math.ceil(((base / 100) * getCdfPerUsd(pricing)) / 100) * 100;
  return formatMoneyMinor(francs * 100, "CDF");
}

export function formatMoneyMinor(amountMinor: number, currency: string): string {
  const major = amountMinor / 100;
  if (currency === "CDF") {
    return `${Math.round(major).toLocaleString("fr-FR")} FC`;
  }
  return `${major.toLocaleString("fr-FR", { minimumFractionDigits: major % 1 ? 2 : 0, maximumFractionDigits: 2 })} $`;
}
