import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, ExternalLink, Info, MapPin } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { NewsCard, NewsVisual, articleDate, formatNewsDate } from "@/components/news/NewsCard";
import { ShareButtons } from "@/components/news/ShareButtons";
import { getPublishedArticleBySlug, relatedArticles, type NewsArticle } from "@/lib/news/repo";
import { newsCategory } from "@/lib/news/taxonomy";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";

// Page mise en cache 10 min, régénérée aussi à chaque publication ou modification.
export const revalidate = 600;
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

async function load(slug: string): Promise<NewsArticle | null> {
  try {
    return await getPublishedArticleBySlug(slug);
  } catch (error) {
    console.error("Actualité indisponible.", error);
    throw error;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const article = await load(slug);
  if (!article) return { title: "Article introuvable", robots: { index: false, follow: true } };
  const path = `/actualites/${article.slug}`;
  return {
    title: article.title,
    description: article.summary.slice(0, 160),
    alternates: { canonical: path },
    // Un simple extrait de la source n'est pas proposé aux moteurs (contenu qui n'est pas d'ActuHome).
    robots: article.summaryOrigin === "source" ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "article",
      url: path,
      title: article.title,
      description: article.summary.slice(0, 200),
      ...(article.useImages && article.imageStored && article.imageUrl ? { images: [{ url: article.imageUrl }] } : {}),
    },
  };
}

function provenance(article: NewsArticle): string {
  if (article.summaryOrigin === "ai") {
    return `Résumé rédigé automatiquement par une intelligence artificielle à partir de l'extrait publié par ${article.sourceName}. Il n'a pas été vérifié par ActuHome et peut comporter des imprécisions : seul l'article original fait foi.`;
  }
  if (article.summaryOrigin === "admin") {
    return `Résumé rédigé par ActuHome à partir de l'article publié par ${article.sourceName}. Pour l'information complète, consultez l'article original.`;
  }
  return `Extrait publié par ${article.sourceName}. Pour l'information complète, consultez l'article original.`;
}

export default async function NewsArticlePage({ params }: Params) {
  const { slug } = await params;
  const article = await load(slug);
  if (!article) notFound();
  const category = newsCategory(article.categorySlug);
  const related = await relatedArticles(article, 3).catch(() => []);
  const path = `/actualites/${article.slug}`;
  const date = articleDate(article);
  const place = [article.city, article.province && article.province !== article.city ? article.province : null].filter(Boolean).join(", ");

  const crumbs = [
    { name: "Accueil", path: "/" },
    { name: "Actualités", path: "/actualites" },
    ...(category ? [{ name: category.label, path: `/actualites?categorie=${category.slug}` }] : []),
    { name: article.title, path },
  ];

  return (
    <AppShell>
      <JsonLd data={breadcrumbJsonLd(crumbs)} />
      <div className="ah-warm-backdrop min-h-screen px-4 pb-28 pt-6 sm:px-6 lg:pb-16">
        <div className="mx-auto max-w-3xl space-y-6">
          <nav aria-label="Fil d'Ariane" className="text-xs text-slate-500">
            <ol className="flex flex-wrap items-center gap-1">
              {crumbs.slice(0, -1).map((c, i) => (
                <li key={c.path} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden="true" />}
                  <Link href={c.path} prefetch={false} className="hover:underline">
                    {c.name}
                  </Link>
                </li>
              ))}
            </ol>
          </nav>

          <article className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            <NewsVisual article={article} className="aspect-[16/7]" />
            <div className="space-y-5 p-5 sm:p-8">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold uppercase tracking-wide">
                {category && (
                  <Link href={`/actualites?categorie=${category.slug}`} prefetch={false} className="text-[#9A7A3A] hover:underline">
                    {category.label}
                  </Link>
                )}
                {place && (
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {place}
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-extrabold leading-tight text-[#0F172A] sm:text-3xl">{article.title}</h1>
              <p className="text-sm text-slate-500">
                Source : <strong className="text-slate-700">{article.sourceName}</strong> · publié le{" "}
                <time dateTime={date}>{formatNewsDate(date)}</time>
              </p>

              <p className="whitespace-pre-line text-base leading-7 text-slate-700">{article.summary}</p>

              {article.topics.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Sujets">
                  {article.topics.map((t) => (
                    <li key={t} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      {t}
                    </li>
                  ))}
                </ul>
              )}

              <p className="flex gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" aria-hidden="true" />
                <span>{provenance(article)}</span>
              </p>

              <a
                href={article.url}
                target="_blank"
                rel="noopener"
                className="inline-flex h-12 items-center gap-2 rounded-2xl bg-[#1E3A5F] px-5 text-sm font-extrabold text-white hover:bg-[#17304F]"
              >
                Lire l&apos;article complet sur {article.sourceName} <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>

              <div className="border-t border-slate-100 pt-5">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Partager</p>
                <ShareButtons url={`${CANONICAL_SITE_URL}${path}`} title={article.title} />
              </div>
            </div>
          </article>

          {related.length > 0 && (
            <section aria-labelledby="a-lire-aussi">
              <h2 id="a-lire-aussi" className="mb-3 text-lg font-extrabold text-[#0F172A]">
                À lire aussi
              </h2>
              <ul className="ah-news-reveal grid gap-4 sm:grid-cols-3">
                {related.map((a) => (
                  <li key={a.id}>
                    <NewsCard article={a} compact />
                  </li>
                ))}
              </ul>
            </section>
          )}

          <p className="text-center">
            <Link href="/actualites" prefetch={false} className="text-sm font-bold text-[#1E3A5F] underline">
              ← Toutes les actualités
            </Link>
          </p>
        </div>
      </div>
    </AppShell>
  );
}
