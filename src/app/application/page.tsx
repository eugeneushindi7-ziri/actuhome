import type { Metadata } from "next";
import Link from "next/link";
import {
  Bell,
  CheckCircle2,
  Download,
  FileCheck2,
  Heart,
  MessageCircle,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ANDROID_APP } from "@/lib/mobile-app";
import { JsonLd } from "@/components/seo/JsonLd";
import { absoluteUrl, SITE_DESCRIPTION } from "@/lib/seo/structured-data";

/** Fiche schema.org de l'application : uniquement des faits (pas de note ni d'avis inventés). */
const APP_JSON_LD = {
  "@context": "https://schema.org",
  "@type": "MobileApplication",
  name: "ActuHome",
  operatingSystem: "Android 8.0 ou supérieur",
  applicationCategory: "LifestyleApplication",
  softwareVersion: ANDROID_APP.version,
  fileSize: ANDROID_APP.sizeLabel,
  downloadUrl: absoluteUrl(ANDROID_APP.url),
  installUrl: absoluteUrl("/application"),
  url: absoluteUrl("/application"),
  description: SITE_DESCRIPTION,
  inLanguage: "fr",
  offers: { "@type": "Offer", price: 0, priceCurrency: "USD" },
  publisher: { "@type": "Organization", name: "ActuHome", url: absoluteUrl("/") },
};

export const metadata: Metadata = {
  title: "Application Android ActuHome",
  alternates: { canonical: "/application" },
  description:
    "Téléchargez gratuitement l'application ActuHome pour Android : annonces, stories, favoris et contact WhatsApp, directement sur votre téléphone.",
};

const FEATURES = [
  { icon: Zap, title: "Tout ActuHome", text: "Les mêmes annonces, vidéos, stories, la carte et la publication que sur le site." },
  { icon: MessageCircle, title: "WhatsApp en un geste", text: "Contactez le vendeur directement depuis l'annonce." },
  { icon: Heart, title: "Vos favoris partout", text: "Retrouvez les biens enregistrés sur le site et dans l'app." },
  { icon: Bell, title: "Toujours à jour", text: "Les nouvelles annonces apparaissent dès leur publication." },
];

const STEPS = [
  {
    title: "Téléchargez le fichier",
    text: `Touchez « Télécharger » : le fichier ${ANDROID_APP.fileName} (${ANDROID_APP.sizeLabel}) s'enregistre sur votre téléphone.`,
  },
  {
    title: "Autorisez l'installation",
    text: "À l'ouverture du fichier, Android demande d'autoriser l'installation depuis votre navigateur ou vos fichiers : touchez « Paramètres », activez l'autorisation puis revenez.",
  },
  {
    title: "Installez et ouvrez",
    text: "Touchez « Installer ». Si Play Protect affiche un avertissement, choisissez « Installer quand même » : l'application est signée par ActuHome.",
  },
];

export default function ApplicationPage() {
  return (
    <AppShell>
      <JsonLd data={APP_JSON_LD} />
      <div className="ah-warm-backdrop min-h-screen px-4 pb-16 pt-8 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-6">
          <section className="overflow-hidden rounded-3xl bg-[#0F1E3A] p-6 text-white shadow-xl sm:p-10 animate-fade-up">
            <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
              <img
                src="/actuhome-icone-512.png"
                alt=""
                className="h-24 w-24 shrink-0 rounded-[1.6rem] object-cover shadow-2xl ring-4 ring-white/15"
              />
              <div className="min-w-0 flex-1">
                <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-bold uppercase tracking-[0.14em] text-[#E8D3A3]">
                  <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Nouveau
                </p>
                <h1 className="mt-3 font-serif text-3xl font-semibold tracking-tight sm:text-4xl">
                  ActuHome sur Android
                </h1>
                <p className="mt-2 max-w-xl text-sm leading-6 text-white/80 sm:text-base">
                  Toutes les annonces immobilières près de chez vous, dans une application rapide et gratuite.
                </p>
              </div>
            </div>

            <div className="mt-7 flex flex-col items-center gap-3 sm:flex-row">
              <a
                href={ANDROID_APP.url}
                download={ANDROID_APP.fileName}
                className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#C5A059] px-7 text-base font-extrabold text-[#0F1E3A] shadow-lg shadow-black/20 transition-transform active:scale-[0.98] sm:w-auto"
              >
                <Download className="h-5 w-5" aria-hidden="true" />
                Télécharger l&apos;application
              </a>
              <p className="text-xs text-white/70">
                Version {ANDROID_APP.version} · {ANDROID_APP.sizeLabel} · {ANDROID_APP.minAndroid} ou plus récent
              </p>
            </div>
          </section>

          <section aria-labelledby="atouts" className="grid gap-3 sm:grid-cols-2">
            <h2 id="atouts" className="sr-only">Ce que propose l&apos;application</h2>
            {FEATURES.map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E3A5F]/8 text-[#1E3A5F]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-[#0F172A]">{title}</p>
                  <p className="mt-0.5 text-sm leading-5 text-[#64748B]">{text}</p>
                </div>
              </div>
            ))}
          </section>

          <section aria-labelledby="installer" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <h2 id="installer" className="text-lg font-extrabold text-[#0F172A]">Installer en 3 étapes</h2>
            <ol className="mt-4 space-y-4">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F] text-sm font-extrabold text-white">
                    {index + 1}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-[#0F172A]">{step.title}</p>
                    <p className="mt-0.5 text-sm leading-6 text-[#475569]">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-5 flex items-start gap-2 rounded-xl bg-[#F8FAFC] p-3 text-sm leading-6 text-[#475569]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#16A34A]" aria-hidden="true" />
              Déjà installée ? Téléchargez simplement la nouvelle version : elle remplace l&apos;ancienne sans perdre votre
              compte.
            </p>
          </section>

          <section aria-labelledby="questions" className="grid gap-3 sm:grid-cols-2">
            <h2 id="questions" className="sr-only">Questions fréquentes</h2>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Smartphone className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" /> Vous avez un iPhone ?
              </p>
              <p className="mt-2 text-sm leading-6 text-[#475569]">
                La version iPhone arrive bientôt. En attendant, ouvrez ActuHome dans Safari, touchez « Partager » puis
                « Sur l&apos;écran d&apos;accueil » pour l&apos;avoir comme une application.
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <p className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <ShieldCheck className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" /> Est-ce sûr ?
              </p>
              <p className="mt-2 text-sm leading-6 text-[#475569]">
                Téléchargez l&apos;application uniquement depuis cette page. Ne l&apos;installez jamais à partir d&apos;un
                fichier reçu d&apos;un inconnu. Vous vous connectez comme sur le site : e-mail et mot de passe, ou
                « Continuer avec Google ».
              </p>
            </div>
          </section>

          <details className="rounded-2xl border border-slate-200 bg-white p-5 text-sm shadow-sm">
            <summary className="flex cursor-pointer items-center gap-2 font-bold text-[#0F172A]">
              <FileCheck2 className="h-4 w-4 text-[#1E3A5F]" aria-hidden="true" /> Informations techniques
            </summary>
            <dl className="mt-3 grid gap-2 text-[#475569] sm:grid-cols-[180px_minmax(0,1fr)]">
              <dt className="font-semibold">Version</dt>
              <dd>
                {ANDROID_APP.version} (publiée le {ANDROID_APP.releasedAt})
              </dd>
              <dt className="font-semibold">Compatibilité</dt>
              <dd>{ANDROID_APP.minAndroid} ou plus récent</dd>
              <dt className="font-semibold">Empreinte SHA-256</dt>
              <dd className="break-all font-mono text-xs">{ANDROID_APP.sha256}</dd>
            </dl>
          </details>

          <p className="text-center text-xs text-[#64748B]">
            En installant l&apos;application, vous acceptez nos{" "}
            <Link prefetch={false} href="/conditions" className="font-semibold underline">
              conditions d&apos;utilisation
            </Link>{" "}
            et notre{" "}
            <Link prefetch={false} href="/confidentialite" className="font-semibold underline">
              politique de confidentialité
            </Link>
            .
          </p>
        </div>
      </div>
    </AppShell>
  );
}
