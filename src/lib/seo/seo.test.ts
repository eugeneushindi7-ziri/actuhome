/* eslint-disable @typescript-eslint/no-explicit-any -- lecture libre du JSON-LD dans les tests */
import { describe, expect, it } from "vitest";
import type { Agency, AgencyReview, Property } from "@/types/actuhome";
import robots, { AI_SEARCH_BOTS, AI_TRAINING_BOTS, BLOCKED_BOTS } from "@/app/robots";
import { agencyJsonLd, propertyJsonLd, serializeJsonLd } from "./structured-data";
import { describeProperty, placeLabel, propertyHeadline } from "./text";

// Données fictives, uniquement pour les tests (jamais écrites en base).
const property = {
  id: "p1",
  agencyId: "a1",
  refCode: "AH-TEST",
  title: "Studio test",
  description: "Studio lumineux </script><b>proche du lac</b>, eau et électricité.",
  transactionType: "location",
  propertyType: "studio",
  price: 150,
  currency: "USD",
  pricePeriod: "mois",
  surfaceM2: 30,
  rooms: 1,
  bedrooms: 1,
  bathrooms: 1,
  city: "Goma",
  neighborhood: "Himbi",
  latitude: -1.67,
  longitude: 29.22,
  images: ["/api/media/x.jpg"],
  features: [],
  status: "active",
  isSponsored: false,
  viewsCount: 0,
  whatsappClicksCount: 0,
  favoritesCount: 0,
  createdAt: "2026-12-01T10:00:00.000Z",
} as unknown as Property;

const agency = {
  id: "a1",
  name: "Agence Test",
  slug: "agence-test",
  accountType: "agency",
  logoUrl: "",
  bio: "",
  city: "Goma",
  neighborhood: "Himbi",
  isSuspended: false,
} as unknown as Agency;

describe("textes SEO", () => {
  it("construit un titre lisible à partir des vraies données", () => {
    expect(propertyHeadline(property)).toBe("Studio à louer à Himbi, Goma");
  });
  it("ne répète pas la ville déjà incluse dans le quartier", () => {
    expect(placeLabel("Goma / Katoyi", "Goma")).toBe("Katoyi, Goma");
    expect(placeLabel("Goma", "Goma")).toBe("Goma");
    expect(placeLabel("Himbi", "Goma")).toBe("Himbi, Goma");
  });
  it("limite la description à 160 caractères", () => {
    const long = { ...property, description: "mot ".repeat(200) } as Property;
    expect(describeProperty(long).length).toBeLessThanOrEqual(160);
  });
});

describe("données structurées", () => {
  it("décrit une annonce avec URL canonique absolue et offre disponible", () => {
    const ld = propertyJsonLd(property, agency) as Record<string, any>;
    expect(ld["@type"]).toBe("RealEstateListing");
    expect(ld.url).toBe("https://actuhome.com/biens/p1");
    expect(ld.image).toEqual(["https://actuhome.com/api/media/x.jpg"]);
    expect(ld.offers.availability).toBe("https://schema.org/InStock");
    expect(ld.offers.offeredBy.name).toBe("Agence Test");
  });
  it("marque une annonce louée comme indisponible", () => {
    const ld = propertyJsonLd({ ...property, status: "rented" } as Property, null) as Record<string, any>;
    expect(ld.offers.availability).toBe("https://schema.org/SoldOut");
  });
  it("n'invente pas de note quand il n'y a aucun avis", () => {
    expect((agencyJsonLd(agency, []) as Record<string, any>).aggregateRating).toBeUndefined();
  });
  it("calcule la note uniquement à partir des avis réels", () => {
    const reviews = [{ rating: 5 }, { rating: 4 }] as AgencyReview[];
    const ld = agencyJsonLd(agency, reviews) as Record<string, any>;
    expect(ld.aggregateRating).toMatchObject({ ratingValue: 4.5, reviewCount: 2 });
  });
  it("ne présente pas un particulier comme une agence", () => {
    const ld = agencyJsonLd({ ...agency, accountType: "individual" } as Agency, []) as Record<string, any>;
    expect(ld["@type"]).toBe("ProfilePage");
  });
  it("échappe le HTML pour ne pas fermer la balise script", () => {
    expect(serializeJsonLd(propertyJsonLd(property, agency))).not.toContain("</script>");
  });
});

describe("robots.txt", () => {
  const result = robots();
  const rules = Array.isArray(result.rules) ? result.rules : [result.rules];
  it("pointe vers le sitemap du domaine officiel", () => {
    expect(result.sitemap).toBe("https://actuhome.com/sitemap.xml");
  });
  it("bloque les espaces privés mais laisse les médias accessibles", () => {
    const all = rules.find((r) => r.userAgent === "*")!;
    expect(all.disallow).toEqual(expect.arrayContaining(["/api/", "/admin", "/profil", "/connexion"]));
    expect(all.allow).toEqual(expect.arrayContaining(["/", "/api/media/"]));
  });
  it("sépare les robots IA de recherche et d'entraînement", () => {
    expect(AI_SEARCH_BOTS.some((b) => AI_TRAINING_BOTS.includes(b))).toBe(false);
    const training = rules.find((r) => r.userAgent === AI_TRAINING_BOTS)!;
    expect(training.allow).toEqual(expect.arrayContaining(["/"]));
    expect(training.disallow).toEqual(expect.arrayContaining(["/api/", "/admin", "/profil"]));
    const blocked = rules.find((r) => r.userAgent === BLOCKED_BOTS)!;
    expect(blocked.disallow).toBe("/");
    expect(AI_TRAINING_BOTS).not.toContain("Bytespider");
    expect(result.host).toBeUndefined();
  });
});
