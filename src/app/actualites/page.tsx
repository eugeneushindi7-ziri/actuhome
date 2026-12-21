import type { Metadata } from "next";
import Link from "next/link";
import { after } from "next/server";
import { Newspaper, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { NewsCard } from "@/components/news/NewsCard";
import { collectIfStale } from "@/lib/news/collector";
import { listPublishedArticles, type NewsArticle } from "@/lib/news/repo";
import { NEWS_CATEGORIES, newsCategory } from "@/lib/news/taxonomy";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";

// Une visite peut déclencher la collecte en arrière-plan si la dernière date de plus de 2 h.
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

type SearchParams = Promise<{ categorie?: string; q?: string; page?: string }>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const sp = await searchParams;
  const category = newsCategory(sp.categorie);
  const filtered = Boolean(sp.q || (sp.page && sp.page !== "1"));
  const title = category ? `${category.label} : actualités en RDC` : "Actualités immobilières en RDC";
  return {
    title,
    description: category
      ? `${category.description} Les dernières actualités sélectionnées par ActuHome, avec un lien vers chaque source.`
      : "Marché immobilier, foncier, construction, urbanisme, investissements et infrastructures en RDC : les dernières actualités sélectionnées par ActuHome, avec un lien vers chaque source.",
    alternates: { canonical: category ? `/actualites?categorie=${category.slug}` : "/actualites" },
    // Recherches et pages suivantes : accessibles, mais hors des moteurs (contenu redondant).
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

function pageHref(params: { categorie?: string; q?: string; page?: number }) {
  const sp = new URLSearchParams();
  if (params.categorie) sp.set("categorie", params.categorie);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const s = sp.toString();
  return `/actualites${s ? `?${s}` : ""}`;
}

export default async function NewsPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const category = newsCategory(sp.categorie);
  const q = (sp.q ?? "").trim().slice(0, 100);
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));

  let items: NewsArticle[] = [];
  let total = 0;
  let unavailable = false;
  try {
    ({ items, total } = await listPublishedArticles({ category: category?.slug, q, page, pageSize: PAGE_SIZE }));
  } catch (error) {
    console.error("Actualités indisponibles.", error);
    unavailable = true;
  }
  after(() => collectIfStale());

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const [lead, ...rest] = page === 1 && !q ? items : [undefined, ...items];

  return (
    <AppShell>
      <JsonLd data={breadcrumbJsonLd([{ name: "Accueil", path: "/" }, { name: "Actualités", path: "/actualites" }])} />
      <div className="ah-warm-backdrop min-h-screen px-4 pb-28 pt-6 sm:px-6 lg:pb-16">
        <div className="mx-auto max-w-6xl space-y-6">
          <header className="overflow-hidden rounded-3xl bg-[#0F1E3A] p-6 text-white shadow-xl sm:p-9">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#E8D3A3]">
              <Newspaper className="h-3.5 w-3.5" aria-hidden="true" /> Actualités
            </p>
            <h1 className="mt-3 text-2xl font-extrabold sm:text-4xl">
              {category ? category.label : "L'actualité immobilière en RDC"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/80 sm:text-base">
              {category
                ? category.description
                : "Marché, foncier, construction, urbanisme, investissements et infrastructures : une sélection d'articles de médias congolais et internationaux, résumés en français, avec un lien vers chaque source."}
            </p>
            <form action="/actualites" method="get" role="search" className="mt-5 flex max-w-xl gap-2">
              {category && <input type="hidden" name="categorie" value={category.slug} />}
              <label className="relative flex-1">
                <span className="sr-only">Rechercher un article</span>
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  name="q"
                  defaultValue={q}
                  maxLength={100}
                  placeholder="Rechercher : cadastre, Goma, loyers…"
                  className="h-12 w-full rounded-2xl border-0 bg-white pl-10 pr-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-[#C5A059]/40"
                />
              </label>
              <button className="h-12 rounded-2xl bg-[#C5A059] px-5 text-sm font-extrabold text-[#0F1E3A] hover:bg-[#d4b06a]">Rechercher</button>
            </form>
          </header>

          <nav aria-label="Catégories" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <ul className="flex gap-2 whitespace-nowrap pb-1">
              {[{ slug: undefined, label: "Toutes" }, ...NEWS_CATEGORIES].map((c) => {
                const active = (c.slug ?? null) === (category?.slug ?? null);
                return (
                  <li key={c.slug ?? "all"}>
                    <Link
                      prefetch={false}
                      href={pageHref({ categorie: c.slug, q })}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex h-10 items-center rounded-full px-4 text-sm font-bold transition-colors ${
                        active ? "bg-[#1E3A5F] text-white" : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                      }`}
                    >
                      {c.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {q && (
            <p className="text-sm text-slate-600">
              {total} résultat{total > 1 ? "s" : ""} pour « {q} ».{" "}
              <Link href={pageHref({ categorie: category?.slug })} className="font-semibold text-[#1E3A5F] underline">
                Effacer la recherche
              </Link>
            </p>
          )}

          {unavailable ? (
            <p className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-800">
              Les actualités sont momentanément indisponibles. Réessayez dans quelques instants.
            </p>
          ) : items.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <Newspaper className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
              <p className="mt-3 font-bold text-[#0F172A]">
                {q || category ? "Aucun article ne correspond pour le moment." : "Les premières actualités arrivent bientôt."}
              </p>
              <p className="mt-1 text-sm text-slate-500">La sélection est mise à jour plusieurs fois par jour.</p>
            </div>
          ) : (
            <>
              {lead && (
                <div className="ah-news-reveal grid gap-4 lg:grid-cols-[1.4fr_1fr]">
                  <NewsCard article={lead} />
                  <div className="grid gap-4">
                    {rest.slice(0, 2).map((a) => a && <NewsCard key={a.id} article={a} compact />)}
                  </div>
                </div>
              )}
              <ul className="ah-news-reveal grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {rest.slice(lead ? 2 : 0).map(
                  (a) =>
                    a && (
                      <li key={a.id}>
                        <NewsCard article={a} />
                      </li>
                    )
                )}
              </ul>
            </>
          )}

          {pages > 1 && (
            <nav aria-label="Pages" className="flex items-center justify-center gap-2">
              {page > 1 && (
                <Link prefetch={false} href={pageHref({ categorie: category?.slug, q, page: page - 1 })} className="h-10 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[#1E3A5F]">
                  ← Plus récents
                </Link>
              )}
              <span className="px-2 text-sm text-slate-500">
                Page {page} sur {pages}
              </span>
              {page < pages && (
                <Link prefetch={false} href={pageHref({ categorie: category?.slug, q, page: page + 1 })} className="h-10 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-bold text-[#1E3A5F]">
                  Plus anciens →
                </Link>
              )}
            </nav>
          )}

          <p className="text-center text-xs leading-5 text-slate-500">
            Les articles appartiennent à leurs médias. ActuHome sélectionne et résume, et renvoie toujours vers la source.
            Les résumés automatiques peuvent contenir des erreurs : seul l&apos;article original fait foi.
          </p>
        </div>
      </div>
    </AppShell>
  );
}
