import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { AgencyProfileClient } from "@/components/agencies/AgencyProfileClient";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPublicAgency } from "@/lib/seo/public-data";
import { describeAgency } from "@/lib/seo/text";
import { absoluteUrl, agencyJsonLd, agencyPath, breadcrumbJsonLd } from "@/lib/seo/structured-data";

/** Anciennes adresses de profils (renommés) : redirection permanente vers l'adresse actuelle. */
const LEGACY_AGENCY_SLUGS: Record<string, string> = {
  "horizon-immo-abidjan": "horizon-immo-kinshasa",
  "teranga-prestige-dakar": "katanga-prestige-immobilier",
  "jean-marc-kouame": "jean-marc-muteba",
};

/**
 * Page mise en cache et régénérée au plus toutes les 5 minutes (ISR) : réponse immédiate pour les visiteurs
 * et les moteurs de recherche. Les données à jour (vues, favoris…) sont rechargées dans le navigateur.
 * Aucune page vendeur n'est pré-générée à la compilation : chacune l'est à sa première visite.
 */
export const revalidate = 300;
export async function generateStaticParams() {
  return [];
}

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const found = await getPublicAgency(decodeURIComponent(slug));
  if (!found) return { title: "Profil introuvable", robots: { index: false, follow: true } };
  const { agency, properties } = found;
  const kind = agency.accountType === "agency" ? "Agence immobilière" : "Annonceur";
  const image = absoluteUrl(agency.logoUrl || agency.coverUrl);
  return {
    title: `${agency.name} – ${kind} à ${agency.city}`,
    description: describeAgency(agency, properties.length),
    alternates: { canonical: agencyPath(agency) },
    // Profil sans annonce ni présentation : pas assez utile pour les résultats de recherche.
    robots: properties.length === 0 && !agency.bio.trim() ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "profile",
      url: agencyPath(agency),
      title: `${agency.name} sur ActuHome`,
      description: describeAgency(agency, properties.length),
      ...(image ? { images: [{ url: image, alt: agency.name }] } : {}),
    },
  };
}

export default async function AgencyPublicProfilePage({ params }: Params) {
  const { slug: rawSlug } = await params;
  const slug = decodeURIComponent(rawSlug);
  const legacy = LEGACY_AGENCY_SLUGS[slug];
  if (legacy) permanentRedirect(`/agences/${legacy}`);

  const found = await getPublicAgency(slug);
  if (!found) notFound();
  const { agency, properties, reviews } = found;

  return (
    <>
      <JsonLd
        data={[
          agencyJsonLd(agency, reviews),
          breadcrumbJsonLd([
            { name: "Accueil", path: "/" },
            { name: agency.name, path: agencyPath(agency) },
          ]),
        ]}
      />
      <AgencyProfileClient initialAgency={agency} initialProperties={properties} initialReviews={reviews} />
    </>
  );
}
