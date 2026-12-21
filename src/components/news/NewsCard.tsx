import Link from "next/link";
import { Newspaper } from "lucide-react";
import type { NewsArticle } from "@/lib/news/repo";
import { newsCategory } from "@/lib/news/taxonomy";

export function articleDate(a: Pick<NewsArticle, "publishedAt" | "wentLiveAt" | "collectedAt">): string {
  return a.publishedAt ?? a.wentLiveAt ?? a.collectedAt;
}

export function formatNewsDate(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Africa/Kinshasa" }).format(new Date(iso));
}

export function hasNewsPhoto(article: NewsArticle): boolean {
  return Boolean(article.useImages && article.imageStored && article.imageUrl);
}

/** Photo de l'article d'origine (copiée chez ActuHome), créditée au média ; visuel neutre si aucune photo. */
export function NewsVisual({ article, className = "", credit = true }: { article: NewsArticle; className?: string; credit?: boolean }) {
  if (hasNewsPhoto(article)) {
    return (
      <div className={`relative w-full overflow-hidden bg-slate-100 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={article.imageUrl!}
          alt={article.title}
          loading="lazy"
          decoding="async"
          width={640}
          height={480}
          className="ah-news-media h-full w-full object-cover"
        />
        {credit && (
          <span className="absolute bottom-2 left-2 rounded bg-black/55 px-1.5 py-0.5 text-[10px] font-medium text-white">
            Photo : {article.sourceName}
          </span>
        )}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className={`flex w-full items-center justify-center bg-slate-100 ${className}`}>
      <Newspaper className="h-10 w-10 text-slate-300" strokeWidth={1.5} />
    </div>
  );
}

/** Carte d'article : toute la carte (photo comprise) ouvre l'article. Rendue côté serveur. */
export function NewsCard({ article, compact = false }: { article: NewsArticle; compact?: boolean }) {
  const category = newsCategory(article.categorySlug);
  const place = article.city ?? article.province;
  return (
    <article className="ah-news-card group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
      <Link href={`/actualites/${article.slug}`} className="flex h-full flex-col" prefetch={false}>
        <NewsVisual article={article} className={compact ? "aspect-[16/10]" : "aspect-[16/9]"} />
        <div className="flex flex-1 flex-col gap-1.5 p-4">
          <p className="text-xs font-semibold text-[#9A7A3A]">
            {[category?.label, place].filter(Boolean).join(" · ")}
          </p>
          <h3 className={`text-[15px] font-bold leading-snug text-[#0F172A] group-hover:text-[#1E3A5F] ${compact ? "line-clamp-3" : ""}`}>
            {article.title}
          </h3>
          {!compact && article.summary && <p className="line-clamp-3 text-sm leading-6 text-slate-600">{article.summary}</p>}
          <p className="mt-auto pt-1 text-xs text-slate-500">
            {article.sourceName} · <time dateTime={articleDate(article)}>{formatNewsDate(articleDate(article))}</time>
          </p>
        </div>
      </Link>
    </article>
  );
}
