"use client";

import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import { ActuHomeLogo } from "@/components/ActuHomeLogo";
import type { SiteSettings } from "@/lib/site-settings";

const CITIES = ["Kinshasa", "Lubumbashi", "Goma", "Bukavu", "Kisangani", "Matadi"];

function citySlug(city: string) {
  return city.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

function Column({ title, links }: { title: string; links: Array<{ href: string; label: string; external?: boolean }> }) {
  return (
    <div>
      <h2 className="text-sm font-semibold text-white">{title}</h2>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.href + l.label}>
            {l.external ? (
              <a href={l.href} className="text-sm text-white/65 transition-colors hover:text-white">
                {l.label}
              </a>
            ) : (
              <Link prefetch={false} href={l.href} className="text-sm text-white/65 transition-colors hover:text-white">
                {l.label}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Pied de page commun à tout le site. */
export function SiteFooter({ settings, padForBottomNav }: { settings: SiteSettings; padForBottomNav: boolean }) {
  const c = settings.contact;
  const whatsapp = c.supportWhatsapp?.replace(/\D/g, "");
  const socials = [
    { label: "Facebook", url: c.facebookUrl },
    { label: "Instagram", url: c.instagramUrl },
    { label: "TikTok", url: c.tiktokUrl },
  ].filter((s) => /^https:\/\//.test(s.url ?? ""));
  const year = new Date().getFullYear();

  return (
    <footer className={`mt-12 bg-[#0F1E3A] text-white ${padForBottomNav ? "pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0" : ""}`}>
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-x-6 gap-y-10 px-4 py-12 sm:px-6 md:grid-cols-4 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr]">
        <div className="col-span-2 max-w-sm md:col-span-4 lg:col-span-1">
          <ActuHomeLogo inverse size={40} />
          <p className="mt-4 text-sm leading-6 text-white/65">
            Annonces immobilières en République démocratique du Congo : maisons, appartements, parcelles et bureaux à louer
            ou à vendre, avec contact direct des agences et des propriétaires.
          </p>
          <div className="mt-5 space-y-2 text-sm">
            {c.supportEmail && (
              <a href={`mailto:${c.supportEmail}`} className="flex items-center gap-2 text-white/75 hover:text-white">
                <Mail className="h-4 w-4" aria-hidden="true" /> {c.supportEmail}
              </a>
            )}
            {whatsapp && (
              <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-white/75 hover:text-white">
                <MessageCircle className="h-4 w-4" aria-hidden="true" /> +{whatsapp}
              </a>
            )}
          </div>
          {socials.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {socials.map((s) => (
                <li key={s.label}>
                  <a
                    href={s.url}
                    target="_blank"
                    rel="me noopener noreferrer"
                    className="inline-flex h-9 items-center rounded-lg border border-white/15 px-3 text-xs font-semibold text-white/80 hover:border-white/40 hover:text-white"
                  >
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>

        <Column
          title="Explorer"
          links={[
            { href: "/", label: "Toutes les annonces" },
            { href: "/carte", label: "Carte des biens" },
            ...(settings.features.reelsEnabled ? [{ href: "/reels", label: "Vidéos" }] : []),
            { href: "/actualites", label: "Actualités immobilières" },
          ]}
        />
        <Column title="Villes" links={CITIES.map((city) => ({ href: `/immobilier/${citySlug(city)}`, label: `Immobilier à ${city}` }))} />
        <Column
          title="Professionnels"
          links={[
            { href: "/publier", label: "Publier une annonce" },
            { href: "/vendeur", label: "Espace professionnel" },
            { href: "/tarifs", label: "Tarifs et Badge Bleu" },
          ]}
        />
        <Column
          title="ActuHome"
          links={[
            { href: "/a-propos", label: "À propos" },
            { href: "/conditions", label: "Conditions d'utilisation" },
            { href: "/confidentialite", label: "Confidentialité" },
            ...(c.supportEmail ? [{ href: `mailto:${c.supportEmail}`, label: "Nous contacter", external: true }] : []),
          ]}
        />
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-5 text-xs text-white/50 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© {year} ActuHome. Tous droits réservés.</p>
          <p>Immobilier en République démocratique du Congo</p>
        </div>
      </div>
    </footer>
  );
}
