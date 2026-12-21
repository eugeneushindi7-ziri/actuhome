import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ListingSearchPage } from "@/components/seo/ListingSearchPage";
import { getIndexableProperties } from "@/lib/seo/public-data";
import {
  CATEGORIES,
  INTENT_LABEL,
  type Intent,
  categoryPath,
  cityCategoryLinks,
  cityPath,
  citiesWithListings,
  findCategory,
  inCity,
  newestFirst,
  resolveCity,
} from "@/lib/seo/listing-pages";

/** Pages ville et ville × type : logique partagée par /immobilier, /louer et /acheter. */

const NOINDEX = { index: false, follow: true } as const;

async function loadCity(villeSlug: string) {
  const all = await getIndexableProperties();
  const city = resolveCity(villeSlug, all);
  return { all, city };
}

function otherCities(all: Parameters<typeof citiesWithListings>[0], city: string, intent?: Intent, categorySlug?: string) {
  return citiesWithListings(all)
    .filter((c) => c.name.toLowerCase() !== city.toLowerCase())
    .map((c) => {
      if (!intent || !categorySlug) return { label: `Immobilier à ${c.name}`, path: c.path, count: c.count };
      const category = findCategory(intent, categorySlug)!;
      const count = all.filter((p) => inCity(p, c.name) && category.match(p)).length;
      return count > 0
        ? { label: `${category.plural} ${INTENT_LABEL[intent]} à ${c.name}`, path: categoryPath(intent, categorySlug, c.name), count }
        : { label: `Immobilier à ${c.name}`, path: c.path, count: c.count };
    });
}

export async function cityMetadata(villeSlug: string): Promise<Metadata> {
  const { all, city } = await loadCity(villeSlug);
  if (!city) return { title: "Ville introuvable", robots: NOINDEX };
  const count = all.filter((p) => inCity(p, city)).length;
  const path = cityPath(city);
  const title = `Immobilier à ${city} : maisons et parcelles à louer ou à vendre`;
  const description =
    count > 0
      ? `${count} annonce${count > 1 ? "s" : ""} immobilière${count > 1 ? "s" : ""} à ${city} (RDC) sur ActuHome : maisons, appartements, studios et parcelles, avec photos et contact WhatsApp direct.`
      : `Annonces immobilières à ${city} (RDC) sur ActuHome : maisons, appartements, studios et parcelles à louer ou à vendre.`;
  return {
    title,
    description,
    alternates: { canonical: path },
    robots: count > 0 ? undefined : NOINDEX,
    openGraph: { type: "website", url: path, title: `Immobilier à ${city} | ActuHome`, description },
  };
}

export async function CityPage({ villeSlug }: { villeSlug: string }) {
  const { all, city } = await loadCity(villeSlug);
  if (!city) notFound();
  const properties = newestFirst(all.filter((p) => inCity(p, city)));
  const path = cityPath(city);
  return (
    <ListingSearchPage
      heading={`Immobilier à ${city}`}
      subject="biens immobiliers"
      city={city}
      properties={properties}
      path={path}
      crumbs={[
        { name: "Accueil", path: "/" },
        { name: city, path },
      ]}
      related={cityCategoryLinks(all, city)}
      cities={otherCities(all, city)}
    />
  );
}

function resolveCategory(intent: Intent, typeSlug: string) {
  return findCategory(intent, typeSlug);
}

export async function categoryMetadata(intent: Intent, typeSlug: string, villeSlug: string): Promise<Metadata> {
  const category = resolveCategory(intent, typeSlug);
  const { all, city } = await loadCity(villeSlug);
  if (!category || !city) return { title: "Page introuvable", robots: NOINDEX };
  const count = all.filter((p) => inCity(p, city) && category.match(p)).length;
  const path = categoryPath(intent, category.slug, city);
  const label = `${category.plural} ${INTENT_LABEL[intent]} à ${city}`;
  const description =
    count > 0
      ? `${count} annonce${count > 1 ? "s" : ""} de ${category.plural.toLowerCase()} ${INTENT_LABEL[intent]} à ${city} (RDC) sur ActuHome, avec photos, prix et contact WhatsApp direct de l'annonceur.`
      : `${label} (RDC) : les annonces publiées sur ActuHome apparaissent ici, avec photos, prix et contact WhatsApp direct.`;
  return {
    title: `${label} : annonces avec photos`,
    description,
    alternates: { canonical: path },
    robots: count > 0 ? undefined : NOINDEX,
    openGraph: { type: "website", url: path, title: `${label} | ActuHome`, description },
  };
}

export async function CategoryPage({ intent, typeSlug, villeSlug }: { intent: Intent; typeSlug: string; villeSlug: string }) {
  const category = resolveCategory(intent, typeSlug);
  const { all, city } = await loadCity(villeSlug);
  if (!category || !city) notFound();
  const properties = newestFirst(all.filter((p) => inCity(p, city) && category.match(p)));
  const path = categoryPath(intent, category.slug, city);
  const heading = `${category.plural} ${INTENT_LABEL[intent]} à ${city}`;
  const related = [
    { label: `Tout l'immobilier à ${city}`, path: cityPath(city) },
    ...cityCategoryLinks(all, city).filter((l) => l.path !== path),
  ];
  return (
    <ListingSearchPage
      heading={heading}
      subject={`${category.plural.toLowerCase()} ${INTENT_LABEL[intent]}`}
      city={city}
      properties={properties}
      path={path}
      crumbs={[
        { name: "Accueil", path: "/" },
        { name: city, path: cityPath(city) },
        { name: `${category.plural} ${INTENT_LABEL[intent]}`, path },
      ]}
      related={related}
      cities={otherCities(all, city, intent, category.slug)}
    />
  );
}

export { CATEGORIES };
