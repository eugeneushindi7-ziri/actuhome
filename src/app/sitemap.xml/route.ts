import { getIndexableAgencies, getIndexableProperties } from "@/lib/seo/public-data";
import { buildSitemapEntries, renderSitemap } from "@/lib/seo/sitemap";
import { indexableArticles } from "@/lib/news/repo";

// Recalculé au plus toutes les heures, et après chaque publication (refreshPublicPages).
export const revalidate = 3600;

export async function GET() {
  const [properties, agencies] = await Promise.all([getIndexableProperties(), getIndexableAgencies()]);
  // Les actualités ne doivent jamais empêcher la production du plan du site.
  const news = await indexableArticles().catch(() => []);
  return new Response(renderSitemap(buildSitemapEntries(properties, agencies, news)), {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
}
