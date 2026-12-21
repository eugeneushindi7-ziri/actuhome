import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, CalendarDays, FileText, ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SupportEmailLink } from "@/components/legal/SupportEmailLink";

export type LegalSection = {
  id: string;
  title: string;
  content: ReactNode;
};

type LegalDocumentProps = {
  kind: "terms" | "privacy";
  title: string;
  intro: string;
  updatedAt: string;
  summary: string[];
  sections: LegalSection[];
};

/**
 * Mise en page commune des documents juridiques : sommaire, sections numérotées,
 * résumé « en bref » et contact. Lisible en mode clair comme en mode sombre.
 */
export function LegalDocument({ kind, title, intro, updatedAt, summary, sections }: LegalDocumentProps) {
  const other =
    kind === "terms"
      ? { href: "/confidentialite", label: "Politique de confidentialité" }
      : { href: "/conditions", label: "Conditions d'utilisation" };
  const Icon = kind === "terms" ? FileText : ShieldCheck;

  return (
    <AppShell>
      <div className="ah-warm-backdrop min-h-screen px-4 pb-16 pt-8 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <header className="mx-auto mb-8 max-w-3xl text-center animate-fade-up">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#1E3A5F] shadow-sm ring-1 ring-[#E2E8F0]">
              <Icon className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-4 font-serif text-3xl font-semibold tracking-tight text-[#0F1E3A] sm:text-4xl">{title}</h1>
            <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#4A5568] sm:text-base sm:leading-7">{intro}</p>
            <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#E6D8B5] bg-white/80 px-3 py-1 text-xs font-semibold text-[#9A762D]">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Dernière mise à jour : {updatedAt}
            </p>
          </header>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
            <aside className="hidden lg:block">
              <nav
                aria-label="Sommaire"
                className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <p className="mb-2 px-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#64748B]">Sommaire</p>
                <ol className="space-y-0.5 text-sm">
                  {sections.map((section, index) => (
                    <li key={section.id}>
                      <a
                        href={`#${section.id}`}
                        className="flex gap-2 rounded-lg px-2 py-1.5 text-[#475569] transition-colors hover:bg-slate-50 hover:text-[#1E3A5F]"
                      >
                        <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-[#94A3B8]">{index + 1}.</span>
                        <span className="min-w-0">{section.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </nav>
            </aside>

            <article className="min-w-0 space-y-5">
              <section
                aria-labelledby="en-bref"
                className="rounded-2xl border border-[#E6D8B5] bg-[#FFFBF2] p-5 sm:p-6"
              >
                <h2 id="en-bref" className="text-sm font-bold uppercase tracking-[0.14em] text-[#9A762D]">
                  En bref
                </h2>
                <ul className="mt-3 space-y-2 text-sm leading-6 text-[#334155]">
                  {summary.map((item) => (
                    <li key={item} className="flex gap-2">
                      <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#C5A059]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-xs leading-5 text-[#64748B]">
                  Ce résumé facilite la lecture ; seul le texte complet ci-dessous fait foi.
                </p>
              </section>

              <details className="group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-[#0F172A]">
                  Sommaire
                  <ArrowRight className="h-4 w-4 text-[#64748B] transition-transform group-open:rotate-90" aria-hidden="true" />
                </summary>
                <ol className="mt-3 space-y-1 text-sm">
                  {sections.map((section, index) => (
                    <li key={section.id}>
                      <a href={`#${section.id}`} className="flex gap-2 py-1 text-[#475569] hover:text-[#1E3A5F]">
                        <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-[#94A3B8]">{index + 1}.</span>
                        <span className="min-w-0">{section.title}</span>
                      </a>
                    </li>
                  ))}
                </ol>
              </details>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
                {sections.map((section, index) => (
                  <section
                    key={section.id}
                    id={section.id}
                    className="legal-section scroll-mt-24 border-b border-slate-100 py-6 first:pt-0 last:border-b-0 last:pb-0"
                  >
                    <h2 className="flex items-baseline gap-3 font-serif text-xl font-semibold text-[#0F1E3A]">
                      <span className="font-sans text-sm font-bold tabular-nums text-[#C96F21]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      {section.title}
                    </h2>
                    <div className="legal-prose mt-3 space-y-3 text-[15px] leading-7 text-[#334155]">{section.content}</div>
                  </section>
                ))}
              </div>

              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-sm font-bold text-[#0F172A]">Une question ?</p>
                  <p className="mt-1 text-sm leading-6 text-[#475569]">
                    Notre équipe vous répond par e-mail :{" "}
                    <SupportEmailLink className="font-semibold text-[#1E3A5F] underline underline-offset-2" />
                  </p>
                </div>
                <Link
                  prefetch={false}
                  href={other.href}
                  className="lift group flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <span>
                    <span className="block text-xs font-semibold uppercase tracking-[0.14em] text-[#64748B]">À lire aussi</span>
                    <span className="mt-1 block text-sm font-bold text-[#0F172A]">{other.label}</span>
                  </span>
                  <ArrowRight className="h-5 w-5 shrink-0 text-[#1E3A5F] transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </Link>
              </section>
            </article>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
