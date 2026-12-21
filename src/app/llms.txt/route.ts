import { getSiteSettings } from "@/lib/admin-repo";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { getIndexableProperties } from "@/lib/seo/public-data";
import { SITE_DESCRIPTION } from "@/lib/seo/structured-data";
import { citiesWithListings, cityCategoryLinks } from "@/lib/seo/listing-pages";

// Présentation d'ActuHome pour les assistants IA (format llms.txt). Uniquement des faits vérifiables.
export const revalidate = 3600;

export async function GET() {
  const [properties, settings] = await Promise.all([
    getIndexableProperties(),
    getSiteSettings().catch(() => null),
  ]);
  const cities = citiesWithListings(properties);
  const contact = settings?.contact;
  const whatsapp = contact?.supportWhatsapp?.replace(/\D/g, "");
  const socials = [contact?.facebookUrl, contact?.instagramUrl, contact?.tiktokUrl].filter((u): u is string => /^https:\/\//.test(u ?? ""));
  const site = CANONICAL_SITE_URL;

  const lines = [
    "# ActuHome",
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "- Site : " + site + " (en français). Application Android : " + site + "/application",
    "- Publication des annonces gratuite pour les agences et les particuliers ; options payantes de visibilité (Badge Bleu, Boost, Premium) décrites sur " + site + "/tarifs",
    "- Le visiteur contacte l'annonceur directement sur WhatsApp depuis chaque annonce.",
    ...(cities.length > 0
      ? [`- Villes avec des annonces actuellement : ${cities.map((c) => `${c.name} (${c.count})`).join(", ")}.`]
      : []),
    ...(contact?.supportEmail ? [`- Contact : ${contact.supportEmail}`] : []),
    ...(whatsapp ? [`- WhatsApp : +${whatsapp}`] : []),
    ...(socials.length ? [`- Profils officiels : ${socials.join(", ")}`] : []),
    "",
    "## Pages par ville",
    "",
    ...(cities.length > 0
      ? cities.flatMap((c) => [
          `- [Immobilier à ${c.name}](${site}${c.path})`,
          ...cityCategoryLinks(properties, c.name).map((l) => `  - [${l.label} à ${c.name}](${site}${l.path})`),
        ])
      : ["- Aucune annonce publiée pour le moment."]),
    "",
    "## Pages clés",
    "",
    `- [Accueil : dernières annonces](${site}/)`,
    `- [Carte des annonces](${site}/carte)`,
    `- [Actualités immobilières en RDC (sélection et résumés, avec lien vers chaque source)](${site}/actualites)`,
    `- [À propos d'ActuHome](${site}/a-propos)`,
    `- [Tarifs](${site}/tarifs)`,
    `- [Application Android](${site}/application)`,
    `- [Conditions d'utilisation](${site}/conditions)`,
    `- [Confidentialité](${site}/confidentialite)`,
    `- [Plan du site](${site}/sitemap.xml)`,
    "",
  ];

  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
