"use client";

import { OnboardingDraft, OnboardingRole } from "@/types/onboarding";
import { OnboardingStep } from "./onboarding-utils";
import { LivePropertyPreviewCard } from "./LivePropertyPreviewCard";

interface StepReviewProps {
  draft: OnboardingDraft;
  steps: OnboardingStep[];
  userAvatarUrl: string;
  onEdit: (stepIndex: number) => void;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

function EditButton({
  stepId,
  steps,
  onEdit,
}: {
  stepId: OnboardingStep["id"];
  steps: OnboardingStep[];
  onEdit: (stepIndex: number) => void;
}) {
  const stepIndex = steps.findIndex((step) => step.id === stepId);
  if (stepIndex < 0) return null;
  return (
    <button
      type="button"
      onClick={() => onEdit(stepIndex)}
      className="text-sm font-bold text-[#1E3A5F] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15"
    >
      Modifier
    </button>
  );
}

export function StepReview({
  draft,
  steps,
  userAvatarUrl,
  onEdit,
  onChange,
}: StepReviewProps) {
  const isClient = draft.role === "client";
  const roleLabel: Record<OnboardingRole, string> = {
    client: "Client en recherche",
    seller: "Vendeur particulier",
    agency: "Agence immobilière",
  };
  const rows = isClient
    ? [
        ["Profil", roleLabel.client],
        ["Ville recherchée", draft.clientCity],
        [
          "Projet",
          draft.clientIntent === "buy"
            ? "Acheter"
            : draft.clientIntent === "rent"
              ? "Louer"
              : "Acheter ou louer",
        ],
        ["Types de biens", draft.clientPropertyTypes.join(", ")],
      ]
    : [
        [
          "Profil",
          draft.role ? roleLabel[draft.role] : "Profil professionnel",
        ],
        [
          draft.role === "agency" ? "Agence" : "Nom affiché",
          draft.role === "agency" ? draft.agencyName : draft.displayName,
        ],
        ["Ville", draft.city],
        ["Biens proposés", draft.propertyTypes.join(", ")],
        [
          "WhatsApp",
          draft.whatsappNumber
            ? `+${draft.whatsappNumber.replace(/\D/g, "")}`
            : "Non renseigné",
        ],
        [
          "Disponibilités",
          `${draft.availabilityDays.join(", ")} · ${draft.availabilityFrom}–${draft.availabilityTo}`,
        ],
      ];

  return (
    <section aria-labelledby="review-title">
      <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
        Dernière étape
      </p>
      <h1 id="review-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
        {isClient ? "Votre recherche est prête" : "Vérifiez votre espace"}
      </h1>
      <p className="mt-3 text-sm leading-6 text-[#64748B]">
        {isClient
          ? "Vous pourrez ajuster vos préférences à tout moment."
          : "Activez votre profil pour accéder à votre tableau de bord et publier vos biens."}
      </p>
      <div className="mt-7 divide-y divide-slate-100 overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-sm">
        {rows.map(([label, value], index) => (
          <div
            key={label}
            className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5"
          >
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                {label}
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[#0F172A]">
                {value || "À compléter"}
              </p>
            </div>
            {index === 0 ? (
              <EditButton stepId="role" steps={steps} onEdit={onEdit} />
            ) : (
              <EditButton
                stepId={isClient ? "identity" : index < 4 ? "identity" : "whatsapp"}
                steps={steps}
                onEdit={onEdit}
              />
            )}
          </div>
        ))}
        {!isClient && draft.role === "agency" && (
          <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                Badge Bleu
              </p>
              <p className="mt-1 text-sm font-semibold text-[#0F172A]">
                Disponible depuis la grille tarifaire, après l&apos;activation de votre agence
              </p>
              {(draft.registrationNumber || draft.physicalAddress) && (
                <p className="mt-1 text-xs text-[#64748B]">
                  {[draft.registrationNumber, draft.physicalAddress]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
          </div>
        )}
        {!isClient && draft.role === "agency" && (
          <div className="flex items-start justify-between gap-4 px-4 py-4 sm:px-5">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                Spécialités & secteurs
              </p>
              <p className="mt-1 break-words text-sm font-semibold text-[#0F172A]">
                {[...draft.specialties, ...draft.neighborhoods].join(", ") ||
                  "À compléter"}
              </p>
            </div>
            <EditButton stepId="identity" steps={steps} onEdit={onEdit} />
          </div>
        )}
      </div>

      {!isClient && !draft.acceptedCharter && (
        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4">
          <input
            type="checkbox"
            checked={draft.acceptedCharter}
            onChange={(event) => onChange({ acceptedCharter: event.target.checked })}
            className="mt-1 h-5 w-5 shrink-0 accent-[#1E3A5F]"
          />
          <span className="text-sm leading-6 text-slate-700">
            J&apos;accepte la <strong>Charte qualité ActuHome</strong> : biens réels,
            disponibles et à prix transparents.
          </span>
        </label>
      )}
      {isClient ? (
        <div className="mt-5 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-sm leading-6 text-[#64748B]">
          Votre profil sera activé dès la confirmation.
        </div>
      ) : (
        <div className="mt-5 rounded-2xl border border-emerald-100 bg-emerald-50/70 p-4 text-sm leading-6 text-emerald-900">
          <p className="font-bold">À l&apos;activation, vous pourrez :</p>
          <ul className="mt-2 space-y-1">
            <li>✓ Accéder à votre tableau de bord professionnel</li>
            <li>• Publier votre premier bien</li>
            <li>• Poster une Story 24h</li>
            <li>• Suivre vos demandes de Badge Bleu</li>
          </ul>
        </div>
      )}
      <div className="mt-5 lg:hidden">
        <LivePropertyPreviewCard draft={draft} userAvatarUrl={userAvatarUrl} />
      </div>
    </section>
  );
}
