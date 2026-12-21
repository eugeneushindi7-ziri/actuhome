import type { Metadata } from "next";
import Link from "next/link";
import {
  BadgeCheck,
  Building2,
  Flag,
  Heart,
  Map as MapIcon,
  MessageCircle,
  PlaySquare,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { getSiteSettings } from "@/lib/admin-repo";
import { getIndexableAgencies, getIndexableProperties } from "@/lib/seo/public-data";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { breadcrumbJsonLd } from "@/lib/seo/structured-data";

// Villes et coordonnées relues au plus toutes les heures.
export const revalidate = 3600;

export const metadata: Metadata = {
  title: "À propos d'ActuHome : l'immobilier en RDC, en contact direct",
  description:
    "ActuHome réunit les annonces de maisons, appartements, studios, bureaux et parcelles à louer ou à vendre en RDC, publiées par des agences et des particuliers, avec contact direct sur WhatsApp.",
  alternates: { canonical: "/a-propos" },
};

const FOR_SEEKERS = [
  { icon: Search, title: "Rechercher", text: "Filtrez par ville, quartier, type de bien, budget, surface ou nombre de pièces." },
  { icon: MapIcon, title: "Explorer la carte", text: "Repérez les biens quartier par quartier sur la carte." },
  { icon: PlaySquare, title: "Voir avant de se déplacer", text: "Photos, vidéos et Stories publiées par les annonceurs." },
  { icon: Heart, title: "Garder ses favoris", text: "Enregistrez les biens qui vous intéressent et comparez-les." },
  { icon: MessageCircle, title: "Contacter directement", text: "Écrivez à l'annonceur sur WhatsApp depuis l'annonce, sans passer par un intermédiaire." },
];

const FOR_SELLERS = [
  { icon: Upload, title: "Publication gratuite", text: "Agences et particuliers publient leurs annonces gratuitement, avec photos et vidéo." },
  { icon: BadgeCheck, title: "Badge Bleu, Boost, Premium", text: "Options payantes à durée fixe pour gagner en visibilité, sans renouvellement automatique." },
  { icon: Smartphone, title: "Paiement Mobile Money", text: "M-Pesa, Airtel Money ou Orange Money, ou carte bancaire." },
  { icon: Building2, title: "Une page vendeur", text: "Un profil public qui regroupe vos annonces et les avis de vos clients." },
];

const TRUST = [
  { icon: BadgeCheck, text: "Le Badge Bleu signale un compte professionnel vérifié par ActuHome. Il ne garantit pas chaque bien publié." },
  { icon: Flag, text: "Chaque annonce peut être signalée ; les signalements sont examinés et les comptes abusifs suspendus." },
  { icon: Star, text: "Les avis sur les vendeurs sont laissés par des utilisateurs connectés." },
  { icon: ShieldCheck, text: "Ne versez jamais d'argent avant d'avoir visité le bien et vérifié les documents et l'identité de votre interlocuteur." },
];

const FAQ = [
  {
    q: "Qu'est-ce qu'ActuHome ?",
    a: "ActuHome est un site et une application Android d'annonces immobilières pour la République démocratique du Congo : maisons, appartements, studios, bureaux, parcelles et colocations, à louer ou à vendre.",
  },
  {
    q: "Qui publie les annonces ?",
    a: "Des agences immobilières et des particuliers. Chaque annonce indique l'annonceur, avec un lien vers son profil.",
  },
  {
    q: "Comment contacter un propriétaire ou une agence ?",
    a: "Depuis l'annonce, touchez le bouton WhatsApp : la conversation s'ouvre directement avec l'annonceur.",
  },
  {
    q: "Publier une annonce est-il payant ?",
    a: "Non, la publication est gratuite. Badge Bleu, Boost et Premium sont des options payantes, facultatives, à durée fixe.",
  },
];

async function loadFacts() {
  const [properties, agencies, settings] = await Promise.all([
    getIndexableProperties(),
    getIndexableAgencies(),
    getSiteSettings().catch(() => null),
  ]);
  // Villes réellement présentes sur le site (annonces actives et vendeurs actifs).
  const counts = new Map<string, number>();
  for (const city of [...properties.map((p) => p.city), ...agencies.map((a) => a.city)]) {
    const name = city.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase("fr");
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const cities = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key.replace(/(^|[\s-])\p{L}/gu, (m) => m.toLocaleUpperCase("fr")));
  return { cities, contact: settings?.contact ?? null };
}

export default async function AboutPage() {
  const { cities, contact } = await loadFacts();
  const socials = [
    { label: "Facebook", url: contact?.facebookUrl },
    { label: "Instagram", url: contact?.instagramUrl },
    { label: "TikTok", url: contact?.tiktokUrl },
  ].filter((s): s is { label: string; url: string } => Boolean(s.url));
  const whatsapp = contact?.supportWhatsapp?.replace(/\D/g, "");

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "AboutPage",
      url: `${CANONICAL_SITE_URL}/a-propos`,
      name: "À propos d'ActuHome",
      inLanguage: "fr-CD",
      about: { "@id": `${CANONICAL_SITE_URL}/#organization` },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a },
      })),
    },
    breadcrumbJsonLd([
      { name: "Accueil", path: "/" },
      { name: "À propos", path: "/a-propos" },
    ]),
  ];

  return (
    <AppShell>
      <JsonLd data={jsonLd} />
      <div className="ah-warm-backdrop min-h-screen px-4 pb-16 pt-8 sm:px-6">
        <article className="mx-auto max-w-4xl space-y-6">
          <header className="overflow-hidden rounded-3xl bg-[#0F1E3A] p-6 text-white shadow-xl sm:p-10">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#E8D3A3]">À propos</p>
            <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
              ActuHome, l&apos;immobilier en RDC en contact direct
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/85 sm:text-base">
              ActuHome réunit en un seul endroit les annonces de maisons, appartements, studios, bureaux, parcelles et
              colocations à louer ou à vendre en République démocratique du Congo. Les annonces sont publiées par des
              agences immobilières et des particuliers, et chaque visiteur peut écrire directement à l&apos;annonceur sur
              WhatsApp.
            </p>
          </header>

          <section aria-labelledby="chercher" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="chercher" className="text-lg font-extrabold text-[#0F172A]">Pour trouver un logement ou un terrain</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {FOR_SEEKERS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E3A5F]/8 text-[#1E3A5F]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">{title}</p>
                    <p className="mt-0.5 text-sm leading-5 text-[#64748B]">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="vendre" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="vendre" className="text-lg font-extrabold text-[#0F172A]">Pour les agences et les particuliers</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {FOR_SELLERS.map(({ icon: Icon, title, text }) => (
                <li key={title} className="flex gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#C5A059]/15 text-[#8A6A2B]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">{title}</p>
                    <p className="mt-0.5 text-sm leading-5 text-[#64748B]">{text}</p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-wrap gap-3 text-sm font-bold">
              <Link href="/publier" className="rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-white hover:bg-[#162C49]">
                Publier une annonce
              </Link>
              <Link href="/tarifs" className="rounded-xl border border-slate-200 px-4 py-2.5 text-[#1E3A5F] hover:bg-slate-50">
                Voir les tarifs
              </Link>
            </div>
          </section>

          <section aria-labelledby="confiance" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="confiance" className="text-lg font-extrabold text-[#0F172A]">Confiance et sécurité</h2>
            <ul className="mt-4 space-y-3">
              {TRUST.map(({ icon: Icon, text }) => (
                <li key={text} className="flex gap-3 text-sm leading-6 text-[#475569]">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm text-[#64748B]">
              Les règles complètes figurent dans les{" "}
              <Link href="/conditions" className="font-semibold text-[#1E3A5F] underline">
                conditions d&apos;utilisation
              </Link>{" "}
              et la{" "}
              <Link href="/confidentialite" className="font-semibold text-[#1E3A5F] underline">
                politique de confidentialité
              </Link>
              .
            </p>
          </section>

          <section aria-labelledby="zones" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="zones" className="text-lg font-extrabold text-[#0F172A]">Où trouve-t-on des annonces ?</h2>
            <p className="mt-2 text-sm leading-6 text-[#475569]">
              ActuHome est ouvert aux annonceurs de toute la RDC.
              {cities.length > 0 && <> Des annonces et des vendeurs sont actuellement présents à :</>}
            </p>
            {cities.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {cities.map((city) => (
                  <li key={city} className="rounded-full bg-[#F1F5F9] px-3 py-1 text-sm font-semibold text-[#1E3A5F]">
                    {city}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4 flex flex-wrap gap-3 text-sm font-bold">
              <Link href="/" className="rounded-xl bg-[#1E3A5F] px-4 py-2.5 text-white hover:bg-[#162C49]">
                Voir les annonces
              </Link>
              <Link href="/carte" className="rounded-xl border border-slate-200 px-4 py-2.5 text-[#1E3A5F] hover:bg-slate-50">
                Ouvrir la carte
              </Link>
            </div>
          </section>

          <section aria-labelledby="faq" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="faq" className="text-lg font-extrabold text-[#0F172A]">Questions fréquentes</h2>
            <dl className="mt-4 space-y-4">
              {FAQ.map((item) => (
                <div key={item.q}>
                  <dt className="text-sm font-bold text-[#0F172A]">{item.q}</dt>
                  <dd className="mt-1 text-sm leading-6 text-[#475569]">{item.a}</dd>
                </div>
              ))}
            </dl>
          </section>

          {(contact?.supportEmail || whatsapp || socials.length > 0) && (
            <section aria-labelledby="contact" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
              <h2 id="contact" className="text-lg font-extrabold text-[#0F172A]">Nous contacter</h2>
              <ul className="mt-3 space-y-2 text-sm text-[#475569]">
                {contact?.supportEmail && (
                  <li>
                    E-mail :{" "}
                    <a href={`mailto:${contact.supportEmail}`} className="font-semibold text-[#1E3A5F] underline">
                      {contact.supportEmail}
                    </a>
                  </li>
                )}
                {whatsapp && (
                  <li>
                    WhatsApp :{" "}
                    <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="font-semibold text-[#1E3A5F] underline">
                      +{whatsapp}
                    </a>
                  </li>
                )}
                {socials.map((s) => (
                  <li key={s.label}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer me" className="font-semibold text-[#1E3A5F] underline">
                      ActuHome sur {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </article>
      </div>
    </AppShell>
  );
}
