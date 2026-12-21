"use client";

import { ChangeEvent, useState } from "react";
import { OnboardingDraft } from "@/types/onboarding";

interface StepTrustBadgeProps {
  draft: OnboardingDraft;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const inputClass =
  "mt-2 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

export function StepTrustBadge({ draft, onChange }: StepTrustBadgeProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  const uploadDocument = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploading(true);
    setUploadError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch("/api/auth/onboarding/document", {
        method: "POST",
        body,
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Téléversement du justificatif impossible.");
      }
      onChange({
        badgeDocumentId: result.id,
        badgeDocumentName: result.fileName,
        badgeDeferred: false,
      });
    } catch (reason) {
      setUploadError(
        reason instanceof Error ? reason.message : "Téléversement impossible."
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <section aria-labelledby="trust-title">
      <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
        Transparence & confiance
      </p>
      <h1 id="trust-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
        Préparez votre Badge Bleu
      </h1>
      <p className="mt-3 text-sm leading-6 text-[#64748B]">
        La préqualification est facultative. Vos informations ne rendent pas votre agence certifiée :
        le Badge Bleu est attribué après examen par ActuHome.
      </p>

      <div className="mt-7 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5 sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#1877F2]/10 text-2xl text-[#1877F2]" aria-hidden="true">
            ✓
          </span>
          <div>
            <h2 className="font-bold text-[#0F172A]">Une agence identifiable et fiable</h2>
            <p className="mt-1 text-sm leading-6 text-[#64748B]">
              Vous pouvez ajouter une adresse, un numéro d&apos;agrément ou un justificatif maintenant,
              ou compléter votre dossier plus tard depuis votre espace.
            </p>
          </div>
        </div>

        {draft.badgeDeferred ? (
          <div className="mt-5 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm font-semibold text-[#0F172A]">
              Dossier du Badge Bleu reporté
            </p>
            <p className="mt-1 text-sm text-[#64748B]">
              Vous pourrez le compléter depuis votre tableau de bord. Votre agence sera activée sans badge.
            </p>
            <button
              type="button"
              onClick={() => onChange({ badgeDeferred: false })}
              className="mt-3 text-sm font-bold text-[#1E3A5F] underline underline-offset-4"
            >
              Compléter maintenant
            </button>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="physical-address" className="text-sm font-semibold text-[#0F172A]">
                Adresse physique (facultatif)
              </label>
              <input
                id="physical-address"
                value={draft.physicalAddress}
                onChange={(event) => onChange({ physicalAddress: event.target.value })}
                placeholder="Adresse de l'agence"
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="registration-number" className="text-sm font-semibold text-[#0F172A]">
                RCCM / agrément (facultatif)
              </label>
              <input
                id="registration-number"
                value={draft.registrationNumber}
                onChange={(event) => onChange({ registrationNumber: event.target.value })}
                placeholder="Référence du document"
                className={inputClass}
              />
            </div>
            <div>
              <label
                htmlFor="badge-document"
                className="flex min-h-14 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-4 text-center text-sm font-semibold text-[#1E3A5F] transition hover:border-[#1E3A5F]"
              >
                {uploading
                  ? "Téléversement en cours..."
                  : draft.badgeDocumentName || "Ajouter un justificatif (PDF, JPG ou PNG · 2 Mo max)"}
                <input
                  id="badge-document"
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  onChange={uploadDocument}
                  disabled={uploading}
                  className="sr-only"
                />
              </label>
              {uploadError && (
                <p className="mt-2 text-sm text-[#DC2626]" role="alert">
                  {uploadError}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() =>
                onChange({
                  badgeDeferred: true,
                  physicalAddress: "",
                  registrationNumber: "",
                  badgeDocumentId: "",
                  badgeDocumentName: "",
                })
              }
              className="min-h-10 text-sm font-semibold text-[#1E3A5F] underline underline-offset-4"
            >
              Compléter plus tard depuis mon espace
            </button>
          </div>
        )}
      </div>

      <label className="mt-6 flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-sm">
        <input
          type="checkbox"
          checked={draft.acceptedCharter}
          onChange={(event) => onChange({ acceptedCharter: event.target.checked })}
          className="mt-1 h-5 w-5 shrink-0 accent-[#1E3A5F]"
        />
        <span className="text-sm leading-6 text-[#334155]">
          J&apos;accepte la <strong>Charte qualité ActuHome</strong> et m&apos;engage à publier
          des biens réels, disponibles et à des prix transparents.
        </span>
      </label>
    </section>
  );
}
