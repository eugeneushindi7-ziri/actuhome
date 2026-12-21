import type { Agency, Property } from "@/types/actuhome";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { absoluteUrl, agencyPath, propertyPath } from "@/lib/seo/structured-data";
import { populatedListingPages } from "@/lib/seo/listing-pages";

/**
 * Plan du site écrit à la main : chaque <url> suit l'ordre du schéma sitemaps.org
 * (loc, lastmod, changefreq, priority, puis images) et chaque adresse a un lastmod réel.
 */

/** Dernière modification du contenu des pages fixes (à mettre à jour quand leur texte change). */
export const STATIC_PAGES_UPDATED = "2026-12-16";

type Entry = { loc: string; lastmod: string; changefreq: string; priority: number; images?: string[] };

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function maxDate(dates: Array<string | undefined>): string | undefined {
  return dates.reduce<string | undefined>((max, d) => (d && (!max || d > max) ? d : max), undefined);
}

export function buildSitemapEntries(
  properties: Property[],
  agencies: Agency[],
  news: Array<{ slug: string; updatedAt: string }> = []
): Entry[] {
  const latest = maxDate(properties.map((p) => p.createdAt)) ?? STATIC_PAGES_UPDATED;
  const staticPages: Entry[] = [
    { loc: CANONICAL_SITE_URL, lastmod: latest, changefreq: "daily", priority: 1 },
    { loc: `${CANONICAL_SITE_URL}/carte`, lastmod: latest, changefreq: "daily", priority: 0.8 },
    { loc: `${CANONICAL_SITE_URL}/reels`, lastmod: latest, changefreq: "daily", priority: 0.6 },
    ...[
      ["/tarifs", "monthly", 0.5],
      ["/a-propos", "monthly", 0.5],
      ["/conditions", "yearly", 0.2],
      ["/confidentialite", "yearly", 0.2],
    ].map(([path, changefreq, priority]) => ({
      loc: `${CANONICAL_SITE_URL}${path}`,
      lastmod: STATIC_PAGES_UPDATED,
      changefreq: changefreq as string,
      priority: priority as number,
    })),
  ];

  const listingPages: Entry[] = populatedListingPages(properties).map((page) => ({
    loc: absoluteUrl(page.path)!,
    lastmod: page.lastModified ?? latest,
    changefreq: "daily",
    priority: page.path.startsWith("/immobilier/") ? 0.9 : 0.8,
  }));

  const propertyPages: Entry[] = properties.map((p) => ({
    loc: absoluteUrl(propertyPath(p))!,
    lastmod: p.createdAt,
    changefreq: "weekly",
    priority: 0.7,
    images: p.images
      .slice(0, 5)
      .map((img) => absoluteUrl(img))
      .filter((u): u is string => Boolean(u)),
  }));

  const byAgency = new Map<string, Property[]>();
  for (const p of properties) byAgency.set(p.agencyId, [...(byAgency.get(p.agencyId) ?? []), p]);
  // Profils utiles uniquement : au moins une annonce active ou une présentation.
  const agencyPages: Entry[] = agencies
    .filter((a) => (byAgency.get(a.id)?.length ?? 0) > 0 || a.bio.trim().length > 0)
    .map((a) => ({
      loc: absoluteUrl(agencyPath(a))!,
      lastmod: maxDate([a.createdAt, ...(byAgency.get(a.id) ?? []).map((p) => p.createdAt)]) ?? latest,
      changefreq: "weekly",
      priority: 0.6,
    }));

  // Actualités : page de liste et articles dont le résumé est propre à ActuHome.
  const newsPages: Entry[] = news.length
    ? [
        { loc: `${CANONICAL_SITE_URL}/actualites`, lastmod: news[0].updatedAt, changefreq: "daily", priority: 0.7 },
        ...news.map((n) => ({
          loc: `${CANONICAL_SITE_URL}/actualites/${encodeURIComponent(n.slug)}`,
          lastmod: n.updatedAt,
          changefreq: "monthly",
          priority: 0.5,
        })),
      ]
    : [];

  return [...staticPages, ...listingPages, ...propertyPages, ...agencyPages, ...newsPages];
}

export function renderSitemap(entries: Entry[]): string {
  const urls = entries.map((e) => {
    const images = (e.images ?? [])
      .map((img) => `<image:image><image:loc>${xmlEscape(img)}</image:loc></image:image>`)
      .join("");
    return `<url><loc>${xmlEscape(e.loc)}</loc><lastmod>${xmlEscape(e.lastmod)}</lastmod><changefreq>${e.changefreq}</changefreq><priority>${e.priority}</priority>${images}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join("\n")}
</urlset>
`;
}
