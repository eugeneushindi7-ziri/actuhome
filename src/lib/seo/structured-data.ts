import type { Agency, AgencyReview, Property } from "@/types/actuhome";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { describeProperty } from "@/lib/seo/text";

/**
 * Données structurées schema.org (JSON-LD) construites uniquement à partir des données réelles :
 * aucune valeur inventée (pas de note sans avis, pas d'adresse précise non publiée, pas de prix estimé).
 */

type JsonLd = Record<string, unknown>;

export const SITE_NAME = "ActuHome";
export const SITE_DESCRIPTION =
  "Plateforme immobilière en République démocratique du Congo : maisons, appartements, studios, parcelles et colocations à louer ou à vendre, avec contact direct des propriétaires et agences sur WhatsApp.";

export function absoluteUrl(pathOrUrl: string | undefined | null): string | undefined {
  if (!pathOrUrl) return undefined;
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  if (!pathOrUrl.startsWith("/")) return undefined;
  return `${CANONICAL_SITE_URL}${pathOrUrl}`;
}

export const propertyPath = (p: Pick<Property, "id">) => `/biens/${encodeURIComponent(p.id)}`;
export const agencyPath = (a: Pick<Agency, "slug">) => `/agences/${encodeURIComponent(a.slug)}`;

const ACCOMMODATION_TYPES: Record<Property["propertyType"], string> = {
  maison: "House",
  appartement: "Apartment",
  studio: "Apartment",
  bureau: "Place",
  terrain: "Place",
};

const UNIT_CODES: Partial<Record<Property["pricePeriod"], { code: string; text: string }>> = {
  mois: { code: "MON", text: "mois" },
  jour: { code: "DAY", text: "jour" },
};

function postalAddress(city: string, neighborhood?: string): JsonLd {
  return {
    "@type": "PostalAddress",
    ...(neighborhood ? { streetAddress: neighborhood } : {}),
    addressLocality: city,
    addressCountry: "CD",
  };
}

export function organizationJsonLd(contact: { email?: string; whatsapp?: string; sameAs?: string[] }): JsonLd {
  const contactPoints: JsonLd[] = [];
  if (contact.email || contact.whatsapp) {
    contactPoints.push({
      "@type": "ContactPoint",
      contactType: "customer support",
      areaServed: "CD",
      availableLanguage: ["fr"],
      ...(contact.email ? { email: contact.email } : {}),
      ...(contact.whatsapp ? { url: `https://wa.me/${contact.whatsapp.replace(/\D/g, "")}` } : {}),
    });
  }
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${CANONICAL_SITE_URL}/#organization`,
    name: SITE_NAME,
    url: CANONICAL_SITE_URL,
    logo: absoluteUrl("/actuhome-icone-512.png"),
    description: SITE_DESCRIPTION,
    areaServed: { "@type": "Country", name: "République démocratique du Congo" },
    ...(contactPoints.length ? { contactPoint: contactPoints } : {}),
    // Comptes officiels renseignés par l'administrateur (Facebook, Instagram, TikTok).
    ...(contact.sameAs?.length ? { sameAs: contact.sameAs } : {}),
  };
}

export function websiteJsonLd(): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${CANONICAL_SITE_URL}/#website`,
    name: SITE_NAME,
    url: CANONICAL_SITE_URL,
    inLanguage: "fr-CD",
    publisher: { "@id": `${CANONICAL_SITE_URL}/#organization` },
  };
}

export function breadcrumbJsonLd(items: { name: string; path: string }[]): JsonLd {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** Texte par défaut des annonces publiées sans description : jamais présenté comme une description. */
export const PLACEHOLDER_DESCRIPTION = "Bien publié sur ActuHome.";
export function hasRealDescription(text: string): boolean {
  const t = text.trim();
  return t.length > 0 && t !== PLACEHOLDER_DESCRIPTION;
}

export function propertyJsonLd(property: Property, agency: Agency | null): JsonLd {
  const url = absoluteUrl(propertyPath(property));
  const images = property.images.map(absoluteUrl).filter(Boolean);
  const unit = UNIT_CODES[property.pricePeriod];
  const available = property.status === "active";

  const accommodation: JsonLd = {
    "@type": ACCOMMODATION_TYPES[property.propertyType] ?? "Place",
    name: property.title,
    address: postalAddress(property.city, property.neighborhood),
  };
  if (Number.isFinite(property.latitude) && Number.isFinite(property.longitude) && (property.latitude || property.longitude)) {
    accommodation.geo = { "@type": "GeoCoordinates", latitude: property.latitude, longitude: property.longitude };
  }
  if (accommodation["@type"] !== "Place") {
    if (property.rooms > 0) accommodation.numberOfRooms = property.rooms;
    if (property.bedrooms > 0) accommodation.numberOfBedrooms = property.bedrooms;
    if (property.bathrooms > 0) accommodation.numberOfBathroomsTotal = property.bathrooms;
    if (property.features.length > 0) {
      accommodation.amenityFeature = property.features.map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true }));
    }
  }
  if (property.surfaceM2 > 0) {
    accommodation.floorSize = { "@type": "QuantitativeValue", value: property.surfaceM2, unitCode: "MTK" };
  }

  const offer: JsonLd = {
    "@type": "Offer",
    url,
    price: property.price,
    priceCurrency: property.currency,
    availability: available ? "https://schema.org/InStock" : "https://schema.org/SoldOut",
    businessFunction: property.transactionType === "vente" || property.transactionType === "terrain"
      ? "http://purl.org/goodrelations/v1#Sell"
      : "http://purl.org/goodrelations/v1#LeaseOut",
  };
  if (unit) {
    offer.priceSpecification = {
      "@type": "UnitPriceSpecification",
      price: property.price,
      priceCurrency: property.currency,
      unitCode: unit.code,
      unitText: unit.text,
    };
  }
  if (agency) {
    offer.offeredBy = {
      "@type": agency.accountType === "agency" ? "RealEstateAgent" : "Person",
      name: agency.name,
      url: absoluteUrl(agencyPath(agency)),
    };
  }

  return {
    "@context": "https://schema.org",
    "@type": "RealEstateListing",
    "@id": `${url}#annonce`,
    url,
    name: property.title,
    description: hasRealDescription(property.description) ? property.description : describeProperty(property),
    datePosted: property.createdAt,
    ...(images.length ? { image: images } : {}),
    identifier: property.refCode,
    inLanguage: "fr-CD",
    about: accommodation,
    offers: offer,
  };
}

export function agencyJsonLd(agency: Agency, reviews: AgencyReview[]): JsonLd {
  const url = absoluteUrl(agencyPath(agency));
  if (agency.accountType !== "agency") {
    // Particulier : simple page de profil, sans le présenter comme une agence.
    return {
      "@context": "https://schema.org",
      "@type": "ProfilePage",
      url,
      mainEntity: { "@type": "Person", name: agency.name, ...(agency.bio ? { description: agency.bio } : {}) },
    };
  }
  const rated = reviews.filter((r) => r.rating >= 1 && r.rating <= 5);
  const data: JsonLd = {
    "@context": "https://schema.org",
    "@type": "RealEstateAgent",
    "@id": `${url}#agence`,
    name: agency.name,
    url,
    ...(agency.bio ? { description: agency.bio } : {}),
    ...(agency.logoUrl ? { logo: absoluteUrl(agency.logoUrl), image: absoluteUrl(agency.logoUrl) } : {}),
    address: postalAddress(agency.city, agency.neighborhood),
    ...(agency.serviceAreas?.length
      ? { areaServed: agency.serviceAreas.map((name) => ({ "@type": "Place", name })) }
      : { areaServed: { "@type": "City", name: agency.city } }),
  };
  if (rated.length > 0) {
    const avg = rated.reduce((sum, r) => sum + r.rating, 0) / rated.length;
    data.aggregateRating = {
      "@type": "AggregateRating",
      ratingValue: Math.round(avg * 10) / 10,
      reviewCount: rated.length,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return data;
}

/** Sérialisation sûre dans une balise <script> (pas de fermeture prématurée de la balise). */
export function serializeJsonLd(data: JsonLd | JsonLd[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
