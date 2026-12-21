import Link from "next/link";
import { after } from "next/server";
import { ArrowRight } from "lucide-react";
import { articleDate, formatNewsDate, hasNewsPhoto } from "@/components/news/NewsCard";
import { collectIfStale } from "@/lib/news/collector";
import { listPublishedArticles, type NewsArticle } from "@/lib/news/repo";
import { newsCategory } from "@/lib/news/taxonomy";

/** Carte photo du défilement : la photo invite à ouvrir l'article (toute la carte est cliquable). */
function NewsSlide({ article, hidden = false }: { article: NewsArticle; hidden?: boolean }) {
  const category = newsCategory(article.categorySlug);
  return (
    <li className="w-[250px] shrink-0 sm:w-[280px]" aria-hidden={hidden || undefined}>
      <Link
        href={`/actualites/${article.slug}`}
        prefetch={false}
        tabIndex={hidden ? -1 : undefined}
        className="group block overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={article.imageUrl!}
            alt={hidden ? "" : article.title}
            loading="lazy"
            decoding="async"
            width={560}
            height={420}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
          <span className="absolute bottom-2 left-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white">
            Photo : {article.sourceName}
          </span>
          <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0F172A] shadow-sm">
            Lire <ArrowRight className="h-3 w-3" />
          </span>
        </div>
        <div className="space-y-1 p-3">
          {category && <p className="text-[11px] font-semibold text-[#9A7A3A]">{category.label}</p>}
          <h3 className="line-clamp-2 text-sm font-bold leading-snug text-[#0F172A] group-hover:text-[#1E3A5F]">{article.title}</h3>
          <p className="text-[11px] text-slate-500">
            {article.sourceName} · <time dateTime={articleDate(article)}>{formatNewsDate(articleDate(article))}</time>
          </p>
        </div>
      </Link>
    </li>
  );
}

/**
 * Actualités en bas du fil d'annonces : défilement continu vers la gauche (pause au survol ou au toucher),
 * uniquement les articles qui ont une photo. Rien n'est affiché tant qu'il n'y en a pas.
 */
export async function HomeNews() {
  // Régénération de l'accueil (au plus une fois par heure) : relance la collecte si elle date de plus de 2 h.
  after(() => collectIfStale());
  let items: NewsArticle[] = [];
  try {
    items = (await listPublishedArticles({ page: 1, pageSize: 24 })).items.filter(hasNewsPhoto).slice(0, 10);
  } catch {
    return null;
  }
  if (items.length === 0) return null;
  const animated = items.length >= 3;

  return (
    <section aria-labelledby="actualites-accueil" className="pt-2">
      <div className="mb-3 flex items-end justify-between gap-3">
        <h2 id="actualites-accueil" className="font-display text-xl font-bold text-[#0F172A]">
          Actualités immobilières
        </h2>
        <Link href="/actualites" prefetch={false} className="inline-flex items-center gap-1 text-sm font-semibold text-[#1E3A5F] hover:underline">
          Tout voir <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {animated ? (
        <div className="ah-marquee -mx-3 overflow-hidden px-3 sm:mx-0 sm:px-0">
          <ul className="ah-marquee-track flex w-max gap-3" style={{ ["--ah-marquee-duration" as string]: `${items.length * 7}s` }}>
            {items.map((a) => (
              <NewsSlide key={a.id} article={a} />
            ))}
            {/* Seconde copie pour un défilement sans fin (ignorée par les lecteurs d'écran). */}
            {items.map((a) => (
              <NewsSlide key={`copie-${a.id}`} article={a} hidden />
            ))}
          </ul>
        </div>
      ) : (
        <ul className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
          {items.map((a) => (
            <NewsSlide key={a.id} article={a} />
          ))}
        </ul>
      )}
    </section>
  );
}
