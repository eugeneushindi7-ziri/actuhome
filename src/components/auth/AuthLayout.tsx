"use client";

import Link from "next/link";
import { ArrowLeft, BadgeCheck, Building2, Home, MessageCircle, ShieldCheck } from "lucide-react";
import { ActuHomeLogo } from "@/components/ActuHomeLogo";

const AUDIENCES = [
  {
    icon: Home,
    title: "Particuliers",
    text: "Cherchez, enregistrez vos favoris et contactez directement sur WhatsApp.",
  },
  {
    icon: MessageCircle,
    title: "Vendeurs",
    text: "Publiez gratuitement vos biens et recevez les demandes sans intermédiaire.",
  },
  {
    icon: Building2,
    title: "Agences",
    text: "Gérez votre catalogue, vos Stories, vos boosts et votre Badge Bleu.",
  },
] as const;

export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#F8FAFC] text-[#0F172A] lg:grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* Panneau de marque (bureau) */}
      <section
        aria-hidden="false"
        className="relative hidden overflow-hidden bg-[#10254D] text-white lg:flex lg:min-h-dvh lg:flex-col lg:justify-between lg:p-12 xl:p-16"
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-60"
          style={{
            backgroundImage:
              "radial-gradient(circle at 18% 22%, rgba(197,160,89,0.35) 0, transparent 42%), radial-gradient(circle at 82% 78%, rgba(43,90,140,0.55) 0, transparent 46%), linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
            backgroundSize: "auto, auto, 44px 44px, 44px 44px",
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(160deg,rgba(16,37,77,0.97)_0%,rgba(16,37,77,0.86)_45%,rgba(15,23,42,0.92)_100%)]"
        />

        <div className="relative flex items-center justify-between">
          <Link prefetch={false} href="/" className="inline-flex w-fit items-center" aria-label="Accueil ActuHome">
            <ActuHomeLogo inverse size={42} />
          </Link>
          <Link prefetch={false}
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-xs font-semibold text-white/90 ring-1 ring-white/15 transition hover:bg-white/15"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour au site
          </Link>
        </div>

        <div className="relative max-w-xl space-y-10">
          <div className="space-y-5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#C5A059]/15 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#E8CF97] ring-1 ring-[#C5A059]/30">
              <BadgeCheck className="h-4 w-4" aria-hidden="true" />
              Immobilier en RDC
            </span>
            <h1 className="font-serif text-4xl font-semibold leading-[1.12] tracking-tight xl:text-[52px]">
              Un seul compte pour trouver, publier et vendre en confiance.
            </h1>
            <p className="max-w-lg text-base leading-7 text-white/75">
              Annonces géolocalisées, visites en Stories et contact WhatsApp direct
              avec des professionnels vérifiés.
            </p>
          </div>

          <ul className="grid gap-3">
            {AUDIENCES.map(({ icon: Icon, title, text }) => (
              <li
                key={title}
                className="flex items-start gap-4 rounded-2xl bg-white/[0.06] p-4 ring-1 ring-white/10 backdrop-blur-sm"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#E8CF97]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">{title}</span>
                  <span className="mt-0.5 block text-sm leading-6 text-white/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative flex items-center gap-2 text-xs text-white/60">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Mots de passe chiffrés · sessions sécurisées · paiements opérés par Getapay
        </p>
      </section>

      {/* Formulaire */}
      <section className="flex min-h-dvh flex-col">
        <header className="flex h-16 items-center justify-between border-b border-slate-200/70 bg-white px-5 lg:hidden">
          <Link prefetch={false} href="/" aria-label="Accueil ActuHome">
            <ActuHomeLogo size={32} />
          </Link>
          <Link prefetch={false}
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-[#64748B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Accueil
          </Link>
        </header>
        <div className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:px-8 sm:py-12">
          <div className="w-full max-w-[460px] rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_18px_50px_rgba(15,30,58,0.08)] sm:p-9">
            {children}
          </div>
        </div>
        <footer className="px-5 pb-6 text-center text-xs text-[#94A3B8]">
          © {new Date().getFullYear()} ActuHome ·{" "}
          <Link prefetch={false} href="/conditions" className="hover:underline">Conditions</Link> ·{" "}
          <Link prefetch={false} href="/confidentialite" className="hover:underline">Confidentialité</Link>
        </footer>
      </section>
    </main>
  );
}
