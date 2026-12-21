"use client";

import { PhoneNumberField } from "@/components/auth/PhoneNumberField";
import { OnboardingDraft } from "@/types/onboarding";

interface StepWhatsAppProps {
  draft: OnboardingDraft;
  error?: string;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const DAYS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

export function StepWhatsApp({ draft, error, onChange }: StepWhatsAppProps) {
  const phone = draft.whatsappNumber.replace(/\D/g, "");
  const isValid = phone.length >= 8 && phone.length <= 15;
  const link = isValid
    ? `https://wa.me/${phone}?text=Test%20ActuHome`
    : undefined;

  return (
    <section aria-labelledby="whatsapp-title">
      <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
        Contact direct
      </p>
      <h1 id="whatsapp-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
        Quel numéro WhatsApp afficher ?
      </h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-[#64748B]">
        Les personnes intéressées pourront vous écrire directement depuis vos annonces.
        Aucun code OTP ou SMS ne sera envoyé.
      </p>

      <div className="mt-7 space-y-6">
        <div>
          <PhoneNumberField
            id="onboarding-whatsapp"
            label="Numéro WhatsApp professionnel"
            value={draft.whatsappNumber}
            onChange={(whatsappNumber) => onChange({ whatsappNumber })}
            error={error}
          />
          {link ? (
            <a
              href={link}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#25D366]/10 px-4 text-sm font-bold text-[#128C4A] transition hover:bg-[#25D366]/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/20"
            >
              <span className="text-xl" aria-hidden="true">◉</span>
              Tester mon lien WhatsApp
              <span aria-hidden="true">↗</span>
            </a>
          ) : (
            <p className="mt-3 text-xs text-[#64748B]">
              Saisissez un numéro valide pour tester votre lien WhatsApp.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 text-xl text-[#1E3A5F]" aria-hidden="true">◷</span>
            <div>
              <h2 className="font-bold text-[#0F172A]">
                Vos horaires de disponibilité
              </h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Ils seront affichés sur vos annonces.
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const active = draft.availabilityDays.includes(day);
              return (
                <button
                  type="button"
                  key={day}
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      availabilityDays: active
                        ? draft.availabilityDays.filter((item) => item !== day)
                        : [...draft.availabilityDays, day],
                    })
                  }
                  className={`min-h-10 min-w-11 rounded-xl border px-3 text-sm font-semibold ${
                    active
                      ? "border-[#1E3A5F] bg-[#1E3A5F] text-white"
                      : "border-[#E2E8F0] bg-white text-slate-500"
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="text-xs font-semibold text-slate-600">
              De
              <input
                type="time"
                value={draft.availabilityFrom}
                onChange={(event) => onChange({ availabilityFrom: event.target.value })}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              À
              <input
                type="time"
                value={draft.availabilityTo}
                onChange={(event) => onChange({ availabilityTo: event.target.value })}
                className="mt-1 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A]"
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
