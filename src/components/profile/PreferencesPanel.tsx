"use client";

import React, { useMemo } from "react";
import { Check, Sparkles, Type } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import {
  ACCENTS,
  DEFAULT_PREFERENCES,
  savePreferences,
  usePreferences,
  type AccentPreference,
} from "@/lib/preferences";
import { DRC_CITIES } from "@/lib/rdc";

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: Array<{ id: T; label: string; icon?: React.ReactNode }>;
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-slate-100 p-1">
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.id)}
            className={`inline-flex h-10 min-w-0 items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold transition-all duration-200 sm:text-sm ${
              active ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B] hover:text-[#0F172A]"
            }`}
          >
            {option.icon}
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Apparence et préférences, enregistrées sur cet appareil. */
export function PreferencesPanel() {
  const prefs = usePreferences();
  const { data } = useActuHome();

  const cities = useMemo(() => {
    const withListings = new Set((data?.properties ?? []).filter((p) => p.status === "active").map((p) => p.city));
    return DRC_CITIES.map((c) => c.name).sort((a, b) => Number(withListings.has(b)) - Number(withListings.has(a)) || a.localeCompare(b, "fr"));
  }, [data?.properties]);

  const isDefault = JSON.stringify(prefs) === JSON.stringify(DEFAULT_PREFERENCES);

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-5" aria-labelledby="prefs-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id="prefs-title" className="flex items-center gap-2 text-base font-bold text-[#0F172A]">
            <Sparkles className="h-4 w-4 text-[#C5A059]" /> Apparence et préférences
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B]">Personnalisez ActuHome. Enregistré automatiquement sur cet appareil.</p>
        </div>
        {!isDefault && (
          <button
            type="button"
            onClick={() => savePreferences(DEFAULT_PREFERENCES)}
            className="rounded-xl px-3 py-1.5 text-xs font-bold text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]"
          >
            Réinitialiser
          </button>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Couleur principale</p>
          <div role="radiogroup" aria-label="Couleur principale" className="flex flex-wrap gap-2">
            {(Object.keys(ACCENTS) as AccentPreference[]).map((id) => {
              const active = prefs.accent === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => savePreferences({ accent: id })}
                  className={`group inline-flex h-10 items-center gap-2 rounded-xl border px-3 text-xs font-bold transition-all ${
                    active ? "border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#0F172A]" : "border-slate-200 bg-white text-[#475569] hover:border-slate-300"
                  }`}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-white shadow-sm ring-2 ring-white transition-transform group-hover:scale-110"
                    style={{ backgroundColor: ACCENTS[id].color }}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                  {ACCENTS[id].label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#64748B]">
            <Type className="h-3.5 w-3.5" /> Taille du texte
          </p>
          <Segmented
            label="Taille du texte"
            value={prefs.textSize}
            options={[
              { id: "normal", label: "Standard" },
              { id: "large", label: "Plus grand" },
            ]}
            onChange={(textSize) => savePreferences({ textSize })}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Animations</p>
          <Segmented
            label="Animations"
            value={prefs.motion}
            options={[
              { id: "full", label: "Activées" },
              { id: "reduced", label: "Réduites" },
            ]}
            onChange={(motion) => savePreferences({ motion })}
          />
          <p className="text-[11px] text-[#94A3B8]">« Réduites » rend l&apos;application plus calme et économise la batterie.</p>
        </div>

        <label className="block space-y-2">
          <span className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Ma ville</span>
          <select
            value={prefs.city}
            onChange={(e) => savePreferences({ city: e.target.value })}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10"
          >
            <option value="">Toutes les villes</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
          <span className="block text-[11px] text-[#94A3B8]">À l&apos;ouverture, l&apos;accueil affiche d&apos;abord les annonces de cette ville.</span>
        </label>

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-[#64748B]">Devise du budget</p>
          <Segmented
            label="Devise du budget"
            value={prefs.currency}
            options={[
              { id: "USD", label: "Dollar (USD)" },
              { id: "CDF", label: "Franc (CDF)" },
            ]}
            onChange={(currency) => savePreferences({ currency })}
          />
        </div>
      </div>
    </section>
  );
}
