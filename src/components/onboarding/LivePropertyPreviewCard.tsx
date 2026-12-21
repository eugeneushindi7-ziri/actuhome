"use client";

import { OnboardingDraft } from "@/types/onboarding";

interface LivePropertyPreviewCardProps {
  draft: OnboardingDraft;
  userAvatarUrl: string;
}

export function LivePropertyPreviewCard({
  draft,
  userAvatarUrl,
}: LivePropertyPreviewCardProps) {
  if (draft.role === "client" || !draft.role) return null;
  const isAgency = draft.role === "agency";
  const displayName = isAgency ? draft.agencyName : draft.displayName;
  const image = isAgency
    ? draft.logoDataUrl || userAvatarUrl
    : draft.avatarDataUrl || userAvatarUrl;

  return (
    <aside
      aria-label="Aperçu en direct de votre vitrine"
      className="sticky top-44 space-y-4"
    >
      <div>
        <p className="text-sm font-bold text-[#0F172A]">Aperçu en direct</p>
        <p className="mt-1 text-xs leading-5 text-[#64748B]">
          Voici comment les clients découvriront votre profil.
        </p>
      </div>
      <div className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
        <div className="h-24 bg-[#E9E4DC]">
          <div className="h-full bg-[linear-gradient(125deg,rgba(15,23,42,.1),rgba(15,23,42,.36))]" />
        </div>
        <div className="px-5 pb-5">
          <div className="-mt-8 flex items-end justify-between gap-3">
            <img
              loading="lazy"
              decoding="async"
              src={image || "/actuhome-icone-192.png"}
              alt=""
              className="h-16 w-16 rounded-2xl border-4 border-white bg-white object-cover shadow-sm"
            />
            {isAgency ? (
              <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#1877F2]">
                <span aria-hidden="true">✓</span>
                Badge Bleu à examiner
              </span>
            ) : (
              <span className="mb-1 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                Vendeur particulier
              </span>
            )}
          </div>
          <h2 className="mt-3 truncate text-lg font-bold text-[#0F172A]">
            {displayName || (isAgency ? "Nom de votre agence" : "Votre nom")}
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">
            {draft.city || "Votre ville"}
            {draft.neighborhoods.length > 0
              ? ` · ${draft.neighborhoods.slice(0, 2).join(", ")}`
              : ""}
          </p>
          <p className="mt-3 min-h-10 text-sm leading-5 text-[#475569]">
            {draft.bio ||
              (isAgency
                ? "La présentation de votre agence s'affichera ici."
                : "Vos annonces et vos biens disponibles seront visibles ici.")}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(isAgency ? draft.specialties : draft.propertyTypes)
              .slice(0, 4)
              .map((item) => (
                <span
                  key={item}
                  className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600"
                >
                  {item}
                </span>
              ))}
            {(isAgency ? draft.specialties : draft.propertyTypes).length === 0 && (
              <span className="text-xs text-slate-400">
                Vos spécialités apparaîtront ici.
              </span>
            )}
          </div>
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 p-3">
            <div className="flex items-center gap-3">
              <div className="h-14 w-16 rounded-lg bg-gradient-to-br from-slate-200 to-slate-100" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[#0F172A]">
                  Votre première annonce
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Photos, prix et détails du bien
                </p>
              </div>
            </div>
          </div>
          <div className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366]/10 text-sm font-bold text-[#168447]">
            <span className="text-lg" aria-hidden="true">◉</span>
            Contact WhatsApp direct
          </div>
        </div>
      </div>
      <p className="rounded-xl border border-slate-200 bg-white/80 p-3 text-xs leading-5 text-[#64748B]">
        L&apos;aperçu est indicatif. Vous pourrez publier vos biens et modifier votre vitrine après activation.
      </p>
    </aside>
  );
}
