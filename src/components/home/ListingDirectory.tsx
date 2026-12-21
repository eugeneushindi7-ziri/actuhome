import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Property } from "@/types/actuhome";
import { formatPrice } from "@/lib/whatsapp";
import { propertyPath } from "@/lib/seo/structured-data";
import { propertyHeadline } from "@/lib/seo/text";
import { cityCategoryLinks, citiesWithListings, inCity } from "@/lib/seo/listing-pages";

type Contact = { email?: string; sameAs?: string[] };

const PER_CITY = 5;

/**
 * Annonces par ville, rendues côté serveur : chaque annonce active a un lien dans le HTML de l'accueil
 * (découverte par Google, Bing et les assistants IA), présenté comme un répertoire sobre.
 * Les liens généraux (À propos, conditions, réseaux…) sont dans le pied de page commun.
 */
export function ListingDirectory({ properties }: { properties: Property[]; contact?: Contact }) {
  const cities = citiesWithListings(properties);
  if (cities.length === 0) return null;
  const newest = [...properties].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  return (
    <section aria-labelledby="annonces-par-ville" className="mx-auto w-full max-w-7xl px-3 pt-10 sm:px-6">
      <h2 id="annonces-par-ville" className="font-display text-xl font-bold text-[#0F172A]">
        Annonces par ville
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cities.map((city) => {
          const items = newest.filter((p) => inCity(p, city.name));
          const categories = cityCategoryLinks(properties, city.name);
          return (
            <div key={city.path} className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-bold text-[#0F172A]">
                  <Link prefetch={false} href={city.path} className="hover:text-[#1E3A5F] hover:underline">
                    {city.name}
                  </Link>
                </h3>
                <span className="text-xs text-slate-500">
                  {city.count} annonce{city.count > 1 ? "s" : ""}
                </span>
              </div>

              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {items.slice(0, PER_CITY).map((p) => (
                  <li key={p.id} className="flex items-baseline justify-between gap-3 py-2">
                    <Link prefetch={false} href={propertyPath(p)} className="min-w-0 truncate text-[#334155] hover:text-[#1E3A5F] hover:underline">
                      {propertyHeadline(p)}
                    </Link>
                    <span className="shrink-0 text-xs font-semibold text-[#0F172A] tabular-nums">
                      {formatPrice(p.price, p.pricePeriod, p.currency)}
                    </span>
                  </li>
                ))}
              </ul>

              {categories.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-1.5">
                  {categories.map((l) => (
                    <li key={l.path}>
                      <Link
                        prefetch={false}
                        href={l.path}
                        className="inline-flex h-7 items-center rounded-md border border-slate-200 px-2 text-xs text-[#475569] hover:border-slate-300 hover:text-[#0F172A]"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}

              <Link
                prefetch={false}
                href={city.path}
                className="mt-4 inline-flex items-center gap-1 self-start text-sm font-semibold text-[#1E3A5F] hover:underline"
              >
                Tout l&apos;immobilier à {city.name} <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          );
        })}
      </div>
    </section>
  );
}
