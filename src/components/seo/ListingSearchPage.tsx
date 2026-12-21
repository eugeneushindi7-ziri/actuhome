import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import type { Property } from "@/types/actuhome";
import { AppShell } from "@/components/layout/AppShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { formatPrice } from "@/lib/whatsapp";
import { absoluteUrl, breadcrumbJsonLd, propertyPath } from "@/lib/seo/structured-data";
import { propertyHeadline } from "@/lib/seo/text";
import { neighborhoodCounts, priceRanges } from "@/lib/seo/listing-pages";

type LinkItem = { label: string; path: string; count?: number };

export type ListingSearchPageProps = {
  /** Titre H1, ex. « Maisons à louer à Goma ». */
  heading: string;
  /** Nom court de la recherche, ex. « maisons à louer » (pour les phrases). */
  subject: string;
  city: string;
  properties: Property[];
  crumbs: { name: string; path: string }[];
  path: string;
  /** Autres types de biens dans la même ville. */
  related: LinkItem[];
  /** Autres villes. */
  cities: LinkItem[];
};

function plural(n: number, one: string, many: string) {
  return `${n} ${n > 1 ? many : one}`;
}

/**
 * Page de recherche rendue côté serveur : tout le contenu (texte, liste, liens) est dans le HTML,
 * lisible sans JavaScript par Google, Bing et les assistants IA. Aucun texte inventé :
 * chiffres, quartiers et prix viennent des annonces publiées.
 */
export function ListingSearchPage({ heading, subject, city, properties, crumbs, path, related, cities }: ListingSearchPageProps) {
  const sellers = new Set(properties.map((p) => p.agencyId)).size;
  const quarters = neighborhoodCounts(properties, city);
  const ranges = priceRanges(properties);
  const url = absoluteUrl(path);

  const itemList = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${url}#page`,
    url,
    name: heading,
    inLanguage: "fr-CD",
    about: { "@type": "City", name: city, containedInPlace: { "@type": "Country", name: "République démocratique du Congo" } },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: properties.length,
      itemListElement: properties.slice(0, 50).map((p, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(propertyPath(p)),
        name: propertyHeadline(p),
      })),
    },
  };

  return (
    <AppShell>
      <JsonLd data={[itemList, breadcrumbJsonLd(crumbs)]} />
      <div className="ah-warm-backdrop min-h-screen px-4 pb-28 pt-6 sm:px-6 lg:pb-16">
        <div className="mx-auto max-w-5xl space-y-6">
          <nav aria-label="Fil d'Ariane" className="text-xs text-slate-500">
            <ol className="flex flex-wrap items-center gap-1">
              {crumbs.map((c, i) => (
                <li key={c.path} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden="true" />}
                  {i < crumbs.length - 1 ? (
                    <Link href={c.path} className="hover:underline">
                      {c.name}
                    </Link>
                  ) : (
                    <span aria-current="page" className="font-semibold text-slate-700">
                      {c.name}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>

          <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h1 className="text-2xl font-extrabold text-[#0F172A] sm:text-3xl">{heading}</h1>
            {properties.length > 0 ? (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {plural(properties.length, "annonce", "annonces")} de {subject} à {city}{" "}
                {properties.length > 1 ? "publiées" : "publiée"} sur ActuHome par{" "}
                {plural(sellers, "annonceur", "annonceurs")}.
                {ranges.length > 0 && (
                  <>
                    {" "}
                    Prix publiés :{" "}
                    {ranges
                      .map((r) =>
                        r.min === r.max
                          ? formatPrice(r.min, r.period, r.currency)
                          : `de ${formatPrice(r.min, "total", r.currency)} à ${formatPrice(r.max, r.period, r.currency)}`
                      )
                      .join(" ; ")}
                    .
                  </>
                )}{" "}
                Chaque annonce donne le contact WhatsApp direct de l&apos;annonceur. Visitez toujours le bien avant de
                verser de l&apos;argent.
              </p>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Aucune annonce de {subject} à {city} n&apos;est publiée sur ActuHome pour le moment. Les nouvelles annonces
                apparaissent ici dès leur publication.{" "}
                <Link href="/publier" className="font-semibold text-[#1E3A5F] underline">
                  Publier une annonce gratuitement
                </Link>
              </p>
            )}
          </header>

          {properties.length > 0 && (
            <section aria-labelledby="liste">
              <h2 id="liste" className="sr-only">
                Annonces
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {properties.map((p) => {
                  const headline = propertyHeadline(p);
                  const image = p.images[0];
                  return (
                    <li key={p.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                      <Link href={propertyPath(p)} className="block">
                        {image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={image}
                            alt={headline}
                            loading="lazy"
                            decoding="async"
                            width={640}
                            height={400}
                            className="aspect-[16/10] w-full bg-slate-100 object-cover"
                          />
                        ) : (
                          <div className="aspect-[16/10] w-full bg-slate-100" aria-hidden="true" />
                        )}
                        <div className="space-y-1 p-4">
                          <p className="text-base font-extrabold text-[#1E3A5F]">
                            {formatPrice(p.price, p.pricePeriod, p.currency)}
                          </p>
                          <h3 className="text-sm font-semibold text-[#0F172A]">{headline}</h3>
                          <p className="line-clamp-2 text-xs text-slate-500">{p.title}</p>
                          <p className="flex flex-wrap gap-x-2 text-xs text-slate-500">
                            {p.bedrooms > 0 && <span>{plural(p.bedrooms, "chambre", "chambres")}</span>}
                            {p.surfaceM2 > 0 && <span>{p.surfaceM2} m²</span>}
                            <span>Réf. {p.refCode}</span>
                          </p>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {quarters.length > 0 && (
            <section aria-labelledby="quartiers" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 id="quartiers" className="text-base font-extrabold text-[#0F172A]">
                Quartiers avec des annonces
              </h2>
              <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                {quarters.map((q) => (
                  <li key={q.name} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-slate-700">
                    <MapPin className="h-3.5 w-3.5" aria-hidden="true" /> {q.name} ({q.count})
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(related.length > 0 || cities.length > 0) && (
            <section aria-label="Autres recherches" className="grid gap-4 sm:grid-cols-2">
              {related.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-base font-extrabold text-[#0F172A]">À {city}</h2>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {related.map((l) => (
                      <li key={l.path}>
                        <Link href={l.path} className="text-[#1E3A5F] hover:underline">
                          {l.label}
                        </Link>
                        {l.count !== undefined && <span className="text-slate-500"> ({l.count})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {cities.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-base font-extrabold text-[#0F172A]">Autres villes</h2>
                  <ul className="mt-3 space-y-1.5 text-sm">
                    {cities.map((l) => (
                      <li key={l.path}>
                        <Link href={l.path} className="text-[#1E3A5F] hover:underline">
                          {l.label}
                        </Link>
                        {l.count !== undefined && <span className="text-slate-500"> ({l.count})</span>}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </AppShell>
  );
}
