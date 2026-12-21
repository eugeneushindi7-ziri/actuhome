"use client";

import { ChangeEvent, DragEvent, useState } from "react";
import { OnboardingDraft } from "@/types/onboarding";
import {
  AGENCY_SPECIALTIES,
  PROPERTY_TYPES,
} from "./onboarding-utils";

interface StepIdentityProps {
  draft: OnboardingDraft;
  userAvatarUrl: string;
  onChange: (patch: Partial<OnboardingDraft>) => void;
}

const inputClass =
  "mt-2 h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-4 text-sm text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

function ToggleChoices({
  values,
  selected,
  onToggle,
}: {
  values: string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {values.map((value) => {
        const active = selected.includes(value);
        return (
          <button
            key={value}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(value)}
            className={`min-h-10 rounded-full border px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 ${
              active
                ? "border-[#1E3A5F] bg-[#1E3A5F] text-white"
                : "border-[#E2E8F0] bg-white text-slate-600 hover:border-[#1E3A5F]/50"
            }`}
          >
            {value}
          </button>
        );
      })}
    </div>
  );
}

function addOrRemove(values: string[], item: string): string[] {
  return values.includes(item)
    ? values.filter((value) => value !== item)
    : [...values, item];
}

async function optimizeImage(file: File): Promise<string> {
  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
    throw new Error("Choisissez une image de 5 Mo maximum.");
  }
  const imageUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Lecture de l'image impossible."));
    reader.onerror = () => reject(new Error("Lecture de l'image impossible."));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error("Cette image ne peut pas être ouverte."));
    element.src = imageUrl;
  });
  const scale = Math.min(1, 480 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Optimisation de l'image impossible.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function ImagePicker({
  label,
  image,
  fallback,
  onSelect,
}: {
  label: string;
  image: string;
  fallback: string;
  onSelect: (dataUrl: string) => void;
}) {
  const [error, setError] = useState("");

  const process = async (file?: File) => {
    if (!file) return;
    setError("");
    try {
      onSelect(await optimizeImage(file));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Image invalide.");
    }
  };
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    void process(event.target.files?.[0]);
    event.target.value = "";
  };
  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    void process(event.dataTransfer.files[0]);
  };

  return (
    <div>
      <label
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDrop}
        className="flex cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 transition hover:border-[#1E3A5F]"
      >
        <img
          loading="lazy"
          decoding="async"
          src={image || fallback}
          alt=""
          className="h-16 w-16 shrink-0 rounded-full border border-slate-200 bg-white object-cover"
        />
        <span className="min-w-0">
          <span className="block text-sm font-bold text-[#0F172A]">{label}</span>
          <span className="mt-1 block text-xs text-[#64748B]">
            Glissez une image ici ou cliquez pour en choisir une (5 Mo max).
          </span>
        </span>
        <input
          className="sr-only"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={handleChange}
          aria-label={label}
        />
      </label>
      {error && <p className="mt-2 text-sm text-[#DC2626]">{error}</p>}
    </div>
  );
}

function NeighborhoodInput({
  values,
  onChange,
}: {
  values: string[];
  onChange: (values: string[]) => void;
}) {
  const [value, setValue] = useState("");
  const add = () => {
    const next = value.trim();
    if (next && !values.includes(next)) onChange([...values, next]);
    setValue("");
  };
  return (
    <div>
      <label htmlFor="neighborhood-input" className="text-sm font-semibold text-[#0F172A]">
        Quartiers couverts
      </label>
      <div className="mt-2 flex gap-2">
        <input
          id="neighborhood-input"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          placeholder="Ex. Gombe, Limete"
          className={`${inputClass} mt-0`}
        />
        <button
          type="button"
          onClick={add}
          className="h-12 shrink-0 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-[#1E3A5F] hover:bg-slate-50"
        >
          Ajouter
        </button>
      </div>
      {values.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {values.map((item) => (
            <button
              type="button"
              key={item}
              onClick={() => onChange(values.filter((value) => value !== item))}
              aria-label={`Supprimer ${item}`}
              className="rounded-full bg-[#1E3A5F]/8 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F]"
            >
              {item} ×
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function StepIdentity({
  draft,
  userAvatarUrl,
  onChange,
}: StepIdentityProps) {
  const role = draft.role;
  if (role === "client" || role === null) {
    return (
      <section aria-labelledby="identity-title">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
          Votre recherche
        </p>
        <h1 id="identity-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
          Quel bien recherchez-vous ?
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#64748B]">
          Ces préférences vous aideront à retrouver plus facilement les biens qui vous correspondent.
        </p>
        <div className="mt-7 space-y-6">
          <div>
            <label htmlFor="client-city" className="text-sm font-semibold text-[#0F172A]">
              Ville recherchée
            </label>
            <input
              id="client-city"
              value={draft.clientCity}
              onChange={(event) => onChange({ clientCity: event.target.value })}
              placeholder="Ex. Kinshasa"
              className={inputClass}
              autoComplete="address-level2"
            />
          </div>
          <fieldset>
            <legend className="text-sm font-semibold text-[#0F172A]">
              Votre projet
            </legend>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {[
                ["buy", "Acheter"],
                ["rent", "Louer"],
                ["both", "Les deux"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={draft.clientIntent === value}
                  onClick={() =>
                    onChange({
                      clientIntent: value as OnboardingDraft["clientIntent"],
                    })
                  }
                  className={`min-h-12 rounded-xl border px-2 text-sm font-semibold ${
                    draft.clientIntent === value
                      ? "border-[#1E3A5F] bg-[#1E3A5F]/5 text-[#1E3A5F]"
                      : "border-[#E2E8F0] bg-white text-slate-600"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="text-sm font-semibold text-[#0F172A]">
              Types de biens
            </legend>
            <ToggleChoices
              values={PROPERTY_TYPES}
              selected={draft.clientPropertyTypes}
              onToggle={(value) =>
                onChange({
                  clientPropertyTypes: addOrRemove(draft.clientPropertyTypes, value),
                })
              }
            />
          </fieldset>
        </div>
      </section>
    );
  }

  if (role === "seller") {
    return (
      <section aria-labelledby="identity-title">
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
          Profil vendeur
        </p>
        <h1 id="identity-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
          Présentez-vous aux acheteurs
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#64748B]">
          Votre nom et votre ville apparaîtront sur vos annonces et votre vitrine.
        </p>
        <div className="mt-7 space-y-6">
          <ImagePicker
            label="Votre photo"
            image={draft.avatarDataUrl || userAvatarUrl}
            fallback={userAvatarUrl}
            onSelect={(avatarDataUrl) => onChange({ avatarDataUrl })}
          />
          <div>
            <label htmlFor="display-name" className="text-sm font-semibold text-[#0F172A]">
              Nom affiché
            </label>
            <input
              id="display-name"
              value={draft.displayName}
              onChange={(event) => onChange({ displayName: event.target.value })}
              className={inputClass}
              autoComplete="name"
            />
          </div>
          <div>
            <label htmlFor="seller-city" className="text-sm font-semibold text-[#0F172A]">
              Ville / commune
            </label>
            <input
              id="seller-city"
              value={draft.city}
              onChange={(event) => onChange({ city: event.target.value })}
              placeholder="Ex. Gombe, Kinshasa"
              className={inputClass}
              autoComplete="address-level2"
            />
          </div>
          <fieldset>
            <legend className="text-sm font-semibold text-[#0F172A]">
              Types de biens proposés
            </legend>
            <ToggleChoices
              values={PROPERTY_TYPES}
              selected={draft.propertyTypes}
              onToggle={(value) =>
                onChange({ propertyTypes: addOrRemove(draft.propertyTypes, value) })
              }
            />
          </fieldset>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="identity-title">
      <p className="mb-2 text-sm font-bold uppercase tracking-[0.12em] text-[#1E3A5F]">
        Profil agence
      </p>
      <h1 id="identity-title" className="text-3xl font-bold tracking-tight text-[#0F172A]">
        Donnez confiance dès la première visite
      </h1>
      <p className="mt-3 text-sm leading-6 text-[#64748B]">
        Créez une vitrine claire. Vous pourrez compléter votre dossier de certification plus tard.
      </p>
      <div className="mt-7 space-y-6">
        <ImagePicker
          label="Logo de l'agence"
          image={draft.logoDataUrl || userAvatarUrl}
          fallback={userAvatarUrl}
          onSelect={(logoDataUrl) => onChange({ logoDataUrl })}
        />
        <div>
          <label htmlFor="agency-name" className="text-sm font-semibold text-[#0F172A]">
            Raison sociale
          </label>
          <input
            id="agency-name"
            value={draft.agencyName}
            onChange={(event) => onChange({ agencyName: event.target.value })}
            placeholder="Ex. Horizon Immobilier"
            className={inputClass}
            autoComplete="organization"
          />
        </div>
        <div>
          <label htmlFor="agency-city" className="text-sm font-semibold text-[#0F172A]">
            Ville principale
          </label>
          <input
            id="agency-city"
            value={draft.city}
            onChange={(event) => onChange({ city: event.target.value })}
            placeholder="Ex. Lubumbashi"
            className={inputClass}
            autoComplete="address-level2"
          />
        </div>
        <fieldset>
          <legend className="text-sm font-semibold text-[#0F172A]">
            Spécialités
          </legend>
          <ToggleChoices
            values={AGENCY_SPECIALTIES}
            selected={draft.specialties}
            onToggle={(value) =>
              onChange({ specialties: addOrRemove(draft.specialties, value) })
            }
          />
        </fieldset>
        <fieldset>
          <legend className="text-sm font-semibold text-[#0F172A]">
            Types de biens proposés
          </legend>
          <ToggleChoices
            values={PROPERTY_TYPES}
            selected={draft.propertyTypes}
            onToggle={(value) =>
              onChange({ propertyTypes: addOrRemove(draft.propertyTypes, value) })
            }
          />
        </fieldset>
        <NeighborhoodInput
          values={draft.neighborhoods}
          onChange={(neighborhoods) => onChange({ neighborhoods })}
        />
        <div>
          <label htmlFor="agency-bio" className="text-sm font-semibold text-[#0F172A]">
            Présentation
          </label>
          <textarea
            id="agency-bio"
            maxLength={200}
            value={draft.bio}
            onChange={(event) => onChange({ bio: event.target.value })}
            placeholder="Présentez votre agence en quelques mots."
            className="mt-2 min-h-28 w-full resize-y rounded-xl border border-[#E2E8F0] bg-white p-4 text-sm text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
          />
          <p className="mt-1 text-right text-xs text-[#64748B]">
            {draft.bio.length}/200
          </p>
        </div>
      </div>
    </section>
  );
}
