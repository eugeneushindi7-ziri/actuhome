import type { Metadata } from "next";
import { HomeFeed } from "@/components/home/HomeFeed";
import { JsonLd } from "@/components/seo/JsonLd";
import { ListingDirectory } from "@/components/home/ListingDirectory";
import { HomeNews } from "@/components/news/HomeNews";
import { getIndexableAgencies, getIndexableProperties } from "@/lib/seo/public-data";
import { getSiteSettings } from "@/lib/admin-repo";
import { organizationJsonLd, websiteJsonLd } from "@/lib/seo/structured-data";

// Coordonnées de contact (réglages admin) relues au plus toutes les heures.
export const revalidate = 3600;
// La régénération peut lancer la collecte des actualités en arrière-plan (voir HomeNews).
export const maxDuration = 300;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

async function supportContact() {
  try {
    const settings = await getSiteSettings();
    const c = settings.contact;
    const sameAs = [c.facebookUrl, c.instagramUrl, c.tiktokUrl].filter((u) => /^https:\/\//.test(u));
    return { email: c.supportEmail, whatsapp: c.supportWhatsapp, sameAs };
  } catch {
    return {};
  }
}

export default async function HomePage() {
  const [contact, properties, agencies] = await Promise.all([
    supportContact(),
    getIndexableProperties(),
    getIndexableAgencies(),
  ]);
  // Deux annonces les plus récentes, affichées dès l'ouverture de la page (le fil complet suit).
  const latest = [...properties].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 2);
  const initialFeed = {
    properties: latest,
    agencies: agencies.filter((a) => latest.some((p) => p.agencyId === a.id)),
  };
  return (
    <>
      <JsonLd data={[organizationJsonLd(contact), websiteJsonLd()]} />
      <HomeFeed
        directory={<ListingDirectory properties={properties} contact={contact} />}
        newsSlot={<HomeNews />}
        initialFeed={initialFeed}
      />
    </>
  );
}
