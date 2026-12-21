import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { formatPrice } from "@/lib/whatsapp";
import { PropertyDetailClient } from "@/components/properties/PropertyDetailClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPublicProperty } from "@/lib/seo/public-data";
import { describeProperty, propertyHeadline } from "@/lib/seo/text";
import {
  absoluteUrl,
  agencyPath,
  breadcrumbJsonLd,
  propertyJsonLd,
  propertyPath,
} from "@/lib/seo/structured-data";
import { INTENT_LABEL, categoryPath, cityPath, primaryCategory } from "@/lib/seo/listing-pages";

/**
 * Page mise en cache et régénérée au plus toutes les 5 minutes (ISR) : réponse immédiate pour les visiteurs
 * et les moteurs de recherche. Les données à jour (vues, favoris…) sont rechargées dans le navigateur.
 * Aucune annonce n'est pré-générée à la compilation : chacune l'est à sa première visite.
 */
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const found = await getPublicProperty(id);
  if (!found) {
    return { title: "Annonce introuvable", robots: { index: false, follow: true } };
  }
  const { property } = found;
  const price = formatPrice(property.price, property.pricePeriod, property.currency);
  const title = `${propertyHeadline(property)} – ${price}`;
  const description = describeProperty(property);
  const image = absoluteUrl(property.images[0]);
  const path = propertyPath(property);

  return {
    title,
    description,
    alternates: { canonical: path },
    // Bien vendu ou loué : la page reste accessible mais sort des résultats de recherche.
    robots: property.status === "active" ? undefined : { index: false, follow: true },
    // Même titre que la page : Google, WhatsApp et Facebook affichent le même texte.
    openGraph: {
      type: "article",
      url: path,
      title,
      description,
      ...(image ? { images: [{ url: image, alt: propertyHeadline(property) }] } : {}),
    },
    twitter: { card: image ? "summary_large_image" : "summary" },
  };
}

export default async function PropertyDetailPage({ params }: Params) {
  const { id } = await params;
  const found = await getPublicProperty(id);
  if (!found) notFound();
  const { property, agency } = found;

  // Accueil > Ville > Type > Annonce (repli sur l'annonceur si la ville manque).
  const crumbs = [{ name: "Accueil", path: "/" }];
  const city = property.city.trim();
  const category = city ? primaryCategory(property) : undefined;
  if (city) crumbs.push({ name: city, path: cityPath(city) });
  if (city && category) {
    crumbs.push({ name: `${category.plural} ${INTENT_LABEL[category.intent]}`, path: categoryPath(category.intent, category.slug, city) });
  }
  if (!city && agency) crumbs.push({ name: agency.name, path: agencyPath(agency) });
  crumbs.push({ name: propertyHeadline(property), path: propertyPath(property) });

  return (
    <>
      <JsonLd data={[propertyJsonLd(property, agency), breadcrumbJsonLd(crumbs)]} />
      <PropertyDetailClient propertyId={id} initialProperty={property} initialAgency={agency ?? undefined} />
    </>
  );
}
