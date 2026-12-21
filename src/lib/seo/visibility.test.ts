import { describe, expect, it } from "vitest";
import type { Agency, Property } from "@/types/actuhome";
import {
  citySlug,
  findCategory,
  neighborhoodCounts,
  populatedListingPages,
  primaryCategory,
  resolveCity,
} from "./listing-pages";
import { buildSitemapEntries, renderSitemap } from "./sitemap";
import { indexNowPayload, INDEXNOW_KEY } from "./indexnow";
import { hasRealDescription, propertyJsonLd } from "./structured-data";
import { priceWarning } from "../listing-quality";
import { validateNewProperty } from "../property-validation";

function property(over: Partial<Property> = {}): Property {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    refCode: "AH-TEST01",
    agencyId: "a1",
    title: "Belle maison",
    description: "Bien publié sur ActuHome.",
    transactionType: "location",
    propertyType: "maison",
    price: 300,
    currency: "USD",
    pricePeriod: "mois",
    surfaceM2: 0,
    rooms: 4,
    bedrooms: 3,
    bathrooms: 1,
    city: "Goma",
    neighborhood: "Katoyi",
    latitude: -1.67,
    longitude: 29.22,
    images: [],
    features: [],
    status: "active",
    isSponsored: false,
    viewsCount: 0,
    whatsappClicksCount: 0,
    favoritesCount: 0,
    createdAt: "2026-12-15T10:00:00.000Z",
    ...over,
  };
}

describe("pages par ville et par type", () => {
  it("crée des adresses lisibles sans accents", () => {
    expect(citySlug("Mbuji-Mayi")).toBe("mbuji-mayi");
    expect(citySlug(" Kinshasa ")).toBe("kinshasa");
    expect(citySlug("Likasi Ville")).toBe("likasi-ville");
  });

  it("reconnaît les villes connues et celles des annonces, refuse les autres", () => {
    const list = [property({ city: "Uvira" })];
    expect(resolveCity("goma", list)).toBe("Goma");
    expect(resolveCity("uvira", list)).toBe("Uvira");
    expect(resolveCity("paris", list)).toBeUndefined();
  });

  it("classe les annonces dans la bonne catégorie", () => {
    expect(findCategory("louer", "maison")!.match(property())).toBe(true);
    expect(findCategory("acheter", "maison")!.match(property())).toBe(false);
    expect(findCategory("acheter", "parcelle")!.match(property({ transactionType: "terrain", propertyType: "terrain" }))).toBe(true);
    expect(primaryCategory(property({ transactionType: "colocation" }))?.slug).toBe("colocation");
    expect(primaryCategory(property({ transactionType: "vente", propertyType: "terrain" }))).toMatchObject({ slug: "parcelle", intent: "acheter" });
  });

  it("ne liste que les pages qui ont des annonces", () => {
    const pages = populatedListingPages([property(), property({ id: "2", transactionType: "vente", propertyType: "terrain" })]);
    expect(pages.map((p) => p.path).sort()).toEqual(["/acheter/parcelle/goma", "/immobilier/goma", "/louer/maison/goma"]);
    expect(pages.find((p) => p.path === "/immobilier/goma")!.count).toBe(2);
  });

  it("compte les quartiers sans répéter la ville", () => {
    const counts = neighborhoodCounts([property({ neighborhood: "Goma / Katoyi" }), property({ neighborhood: "Katoyi" }), property({ neighborhood: "Goma" })], "Goma");
    expect(counts).toEqual([{ name: "Katoyi", count: 2 }]);
  });
});

describe("sitemap", () => {
  const agency = { id: "a1", slug: "agence-x", bio: "", createdAt: "2026-12-10T00:00:00.000Z" } as Agency;
  const xml = renderSitemap(
    buildSitemapEntries([property({ images: ["https://x.example/a.webp?w=1&h=2"] })], [agency])
  );

  it("donne un lastmod à chaque adresse, avant les images", () => {
    const urls = xml.match(/<url>.*?<\/url>/g)!;
    expect(urls.length).toBeGreaterThan(5);
    for (const u of urls) expect(u).toMatch(/^<url><loc>[^<]+<\/loc><lastmod>[^<]+<\/lastmod>/);
    expect(xml).toContain("<image:loc>https://x.example/a.webp?w=1&amp;h=2</image:loc>");
  });

  it("inclut les pages ville et type, et les profils actifs", () => {
    expect(xml).toContain("<loc>https://actuhome.com/immobilier/goma</loc>");
    expect(xml).toContain("<loc>https://actuhome.com/louer/maison/goma</loc>");
    expect(xml).toContain("<loc>https://actuhome.com/agences/agence-x</loc><lastmod>2026-12-15T10:00:00.000Z</lastmod>");
  });
});

describe("IndexNow", () => {
  it("n'envoie que des adresses d'actuhome.com, sans doublon", () => {
    const payload = indexNowPayload([
      "https://actuhome.com/biens/1",
      "https://actuhome.com/biens/1",
      "https://autre-site.com/x",
      "pas une adresse",
    ]);
    expect(payload).toEqual({
      host: "actuhome.com",
      key: INDEXNOW_KEY,
      keyLocation: `https://actuhome.com/${INDEXNOW_KEY}.txt`,
      urlList: ["https://actuhome.com/biens/1"],
    });
  });
});

describe("qualité des annonces", () => {
  const long = "Maison de trois chambres avec salon, cuisine, douche intérieure, eau de la Regideso et électricité, parcelle clôturée avec portail, accès facile depuis la route principale.";

  it("accepte une description libre (courte, longue ou vide) pour une annonce", () => {
    const base = { agencyId: "a1", title: "Maison", price: 300, city: "Goma", neighborhood: "Katoyi", images: [] };
    expect(validateNewProperty({ ...base, description: "Courte" }, { requireDescription: true }).ok).toBe(true);
    expect(validateNewProperty({ ...base, description: long }, { requireDescription: true }).ok).toBe(true);
    expect(validateNewProperty({ ...base, description: "" }, { requireDescription: true }).ok).toBe(true);
    expect(validateNewProperty({ ...base, description: "" }).ok).toBe(true);
  });

  it("avertit seulement pour les prix en USD manifestement faux", () => {
    expect(priceWarning("vente", 20, "USD")).toMatch(/très bas/);
    expect(priceWarning("location", 5, "USD")).toMatch(/très bas/);
    expect(priceWarning("location", 150, "USD")).toBeNull();
    expect(priceWarning("vente", 18000, "USD")).toBeNull();
    expect(priceWarning("vente", 20, "CDF")).toBeNull();
  });

  it("ne présente jamais le texte par défaut comme description", () => {
    expect(hasRealDescription("Bien publié sur ActuHome.")).toBe(false);
    const ld = propertyJsonLd(property(), null) as { description: string };
    expect(ld.description).not.toBe("Bien publié sur ActuHome.");
    expect(ld.description).toMatch(/Maison à louer à Katoyi, Goma/);
  });
});
