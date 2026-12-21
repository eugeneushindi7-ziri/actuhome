import type { Property } from "@/types/actuhome";
import { DRC_CITIES } from "@/lib/rdc";

/**
 * Pages de recherche indexables : par ville (/immobilier/goma) et par type
 * (/louer/maison/goma, /acheter/parcelle/goma). Tout est calculé à partir des annonces réelles :
 * une page sans annonce existe pour les visiteurs mais reste hors des moteurs (noindex, absente du sitemap).
 */

export type Intent = "louer" | "acheter";

type Category = {
  slug: string;
  /** « Maisons », « Parcelles »… */
  plural: string;
  /** « maison », « parcelle »… */
  singular: string;
  match: (p: Property) => boolean;
};

const isRental = (p: Property) => p.transactionType === "location" || p.transactionType === "colocation";
const isSale = (p: Property) => p.transactionType === "vente" || p.transactionType === "terrain";

export const CATEGORIES: Record<Intent, Category[]> = {
  louer: [
    { slug: "maison", plural: "Maisons", singular: "maison", match: (p) => isRental(p) && p.propertyType === "maison" },
    { slug: "appartement", plural: "Appartements", singular: "appartement", match: (p) => isRental(p) && p.propertyType === "appartement" },
    { slug: "studio", plural: "Studios", singular: "studio", match: (p) => isRental(p) && p.propertyType === "studio" },
    { slug: "bureau", plural: "Bureaux", singular: "bureau", match: (p) => isRental(p) && p.propertyType === "bureau" },
    { slug: "colocation", plural: "Colocations", singular: "colocation", match: (p) => p.transactionType === "colocation" },
  ],
  acheter: [
    { slug: "maison", plural: "Maisons", singular: "maison", match: (p) => isSale(p) && p.propertyType === "maison" },
    { slug: "appartement", plural: "Appartements", singular: "appartement", match: (p) => isSale(p) && p.propertyType === "appartement" },
    { slug: "studio", plural: "Studios", singular: "studio", match: (p) => isSale(p) && p.propertyType === "studio" },
    { slug: "bureau", plural: "Bureaux", singular: "bureau", match: (p) => isSale(p) && p.propertyType === "bureau" },
    {
      slug: "parcelle",
      plural: "Parcelles",
      singular: "parcelle",
      match: (p) => isSale(p) && (p.propertyType === "terrain" || p.transactionType === "terrain"),
    },
  ],
};

export const INTENT_LABEL: Record<Intent, string> = { louer: "à louer", acheter: "à vendre" };

/** Catégorie principale d'une annonce (la plus précise : « colocation » avant « maison »). */
export function primaryCategory(p: Property): (Category & { intent: Intent }) | undefined {
  for (const intent of ["louer", "acheter"] as Intent[]) {
    const matches = CATEGORIES[intent].filter((c) => c.match(p));
    const best = matches.find((c) => c.slug === "colocation" || c.slug === "parcelle") ?? matches[0];
    if (best) return { ...best, intent };
  }
  return undefined;
}

export function isIntent(value: string): value is Intent {
  return value === "louer" || value === "acheter";
}

export function findCategory(intent: Intent, slug: string): Category | undefined {
  return CATEGORIES[intent].find((c) => c.slug === slug);
}

/** « Mbuji-Mayi » → « mbuji-mayi », « Kinshasa » → « kinshasa ». */
export function citySlug(city: string): string {
  return city
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Nom d'affichage d'une ville à partir de son adresse. Villes connues de la RDC, puis villes
 * réellement présentes dans les annonces. Inconnue : undefined (page 404).
 */
export function resolveCity(slug: string, properties: Property[]): string | undefined {
  const known = DRC_CITIES.find((c) => citySlug(c.name) === slug);
  if (known) return known.name;
  const fromListings = properties.find((p) => p.city.trim() && citySlug(p.city) === slug);
  return fromListings?.city.trim();
}

export const inCity = (p: Property, city: string) => citySlug(p.city) === citySlug(city);

export const cityPath = (city: string) => `/immobilier/${citySlug(city)}`;
export const categoryPath = (intent: Intent, category: string, city: string) =>
  `/${intent}/${category}/${citySlug(city)}`;

/** Les annonces d'abord les plus récentes. */
export function newestFirst(properties: Property[]): Property[] {
  return [...properties].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Quartiers présents, avec leur nombre d'annonces (les quartiers vides de nom sont ignorés). */
export function neighborhoodCounts(properties: Property[], city: string): Array<{ name: string; count: number }> {
  const counts = new Map<string, { name: string; count: number }>();
  for (const p of properties) {
    let name = p.neighborhood.trim();
    if (name.toLowerCase().startsWith(city.toLowerCase())) name = name.slice(city.length).replace(/^[\s/,\-–]+/, "").trim();
    if (!name || name.toLowerCase() === city.toLowerCase()) continue;
    const key = name.toLowerCase();
    const entry = counts.get(key) ?? { name, count: 0 };
    entry.count += 1;
    counts.set(key, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}

/** Fourchette de prix par devise et par période, sans estimation : uniquement les prix publiés. */
export function priceRanges(properties: Property[]): Array<{ currency: string; period: Property["pricePeriod"]; min: number; max: number; count: number }> {
  const groups = new Map<string, { currency: string; period: Property["pricePeriod"]; min: number; max: number; count: number }>();
  for (const p of properties) {
    const key = `${p.currency}|${p.pricePeriod}`;
    const g = groups.get(key) ?? { currency: p.currency, period: p.pricePeriod, min: p.price, max: p.price, count: 0 };
    g.min = Math.min(g.min, p.price);
    g.max = Math.max(g.max, p.price);
    g.count += 1;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count);
}

export type ListingPage = { path: string; count: number; lastModified?: string };

function latest(properties: Property[]): string | undefined {
  return properties.reduce<string | undefined>((max, p) => (!max || p.createdAt > max ? p.createdAt : max), undefined);
}

/** Toutes les pages ville et ville × type qui ont au moins une annonce (pour le sitemap et les liens). */
export function populatedListingPages(properties: Property[]): ListingPage[] {
  const cities = new Map<string, string>();
  for (const p of properties) {
    const name = p.city.trim();
    if (name && !cities.has(citySlug(name))) cities.set(citySlug(name), name);
  }
  const pages: ListingPage[] = [];
  for (const city of cities.values()) {
    const local = properties.filter((p) => inCity(p, city));
    pages.push({ path: cityPath(city), count: local.length, lastModified: latest(local) });
    for (const intent of ["louer", "acheter"] as Intent[]) {
      for (const category of CATEGORIES[intent]) {
        const items = local.filter(category.match);
        if (items.length > 0) {
          pages.push({ path: categoryPath(intent, category.slug, city), count: items.length, lastModified: latest(items) });
        }
      }
    }
  }
  return pages;
}

/** Liens vers les catégories qui ont des annonces dans une ville. */
export function cityCategoryLinks(properties: Property[], city: string) {
  const local = properties.filter((p) => inCity(p, city));
  return (["louer", "acheter"] as Intent[]).flatMap((intent) =>
    CATEGORIES[intent]
      .map((c) => ({
        intent,
        slug: c.slug,
        label: `${c.plural} ${INTENT_LABEL[intent]}`,
        path: categoryPath(intent, c.slug, city),
        count: local.filter(c.match).length,
      }))
      .filter((l) => l.count > 0)
  );
}

/** Villes ayant au moins une annonce, triées par nombre d'annonces. */
export function citiesWithListings(properties: Property[]): Array<{ name: string; path: string; count: number }> {
  const map = new Map<string, { name: string; path: string; count: number }>();
  for (const p of properties) {
    const name = p.city.trim();
    if (!name) continue;
    const key = citySlug(name);
    const entry = map.get(key) ?? { name, path: cityPath(name), count: 0 };
    entry.count += 1;
    map.set(key, entry);
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "fr"));
}
