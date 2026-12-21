"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Mail,
  Store,
  UserRound,
} from "lucide-react";
import { PhoneNumberField } from "@/components/auth/PhoneNumberField";
import { useSiteSettings } from "@/lib/use-site-settings";
import { DEFAULT_CITY, DRC_CITIES } from "@/lib/rdc";

export interface RegisterPayload {
  fullName: string;
  email: string;
  password: string;
  role: "client" | "seller" | "agency";
  city: string;
  neighborhood: string;
  phoneWhatsapp: string;
  agencyName: string;
}

interface RegisterFormProps {
  onSubmit: (payload: RegisterPayload) => Promise<void>;
  onLogin: () => void;
  loading?: boolean;
  /** Vrai si les vendeurs reçoivent leur code par WhatsApp (Twilio configuré). */
  whatsappOtp?: boolean;
}

type Role = RegisterPayload["role"];

const PROFILES: Array<{
  role: Role;
  icon: typeof Home;
  title: string;
  subtitle: string;
  perks: string[];
}> = [
  {
    role: "client",
    icon: Home,
    title: "Je cherche un bien",
    subtitle: "Acheteur ou locataire",
    perks: ["Favoris synchronisés", "Contact WhatsApp direct", "Alertes et carte"],
  },
  {
    role: "seller",
    icon: Store,
    title: "Vendeur particulier",
    subtitle: "Propriétaire, bailleur",
    perks: ["Publication gratuite", "Tableau de bord", "Boosts à partir de 1 $"],
  },
  {
    role: "agency",
    icon: Building2,
    title: "Agence immobilière",
    subtitle: "Professionnel, courtier",
    perks: ["Page agence publique", "Stories & statistiques", "Badge Bleu certifié"],
  },
];

const inputClass =
  "h-12 w-full rounded-xl border border-[#E2E8F0] bg-white px-3 text-sm text-[#0F172A] outline-none transition placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10";

function getPasswordStrength(password: string): number {
  return [
    password.length >= 10,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

export function RegisterForm(props: RegisterFormProps) {
  const settings = useSiteSettings();
  if (!settings.features.registrationsOpen) {
    return (
      <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-center">
        <p className="text-base font-bold text-amber-900">Inscriptions momentanément fermées</p>
        <p className="text-sm leading-6 text-amber-900/80">
          Les nouvelles inscriptions sont suspendues pour le moment. Vous avez déjà un compte ? Connectez-vous.
        </p>
        <button type="button" onClick={props.onLogin} className="inline-flex h-10 items-center rounded-xl bg-[#1E3A5F] px-4 text-sm font-bold text-white">
          Se connecter
        </button>
      </div>
    );
  }
  return <RegisterFormContent {...props} />;
}

function RegisterFormContent({
  onSubmit,
  onLogin,
  loading = false,
  whatsappOtp = false,
}: RegisterFormProps) {
  const [step, setStep] = useState<"profile" | "details">("profile");
  const [role, setRole] = useState<Role>("client");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [agencyName, setAgencyName] = useState("");
  const [city, setCity] = useState(DEFAULT_CITY);
  const [neighborhood, setNeighborhood] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const strength = getPasswordStrength(password);
  const isPro = role !== "client";
  const profile = PROFILES.find((item) => item.role === role)!;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (fullName.trim().length < 2) {
      setError("Indiquez votre nom complet.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Veuillez entrer une adresse e-mail valide.");
      return;
    }
    if (password.length < 10) {
      setError("Choisissez un mot de passe d'au moins 10 caractères.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    const businessName = role === "seller" ? agencyName.trim() || fullName.trim() : agencyName.trim();
    if (isPro && (businessName.length < 2 || !/^243[0-9]{9}$/.test(phone.replace(/\D/g, "")))) {
      setError(
        role === "agency"
          ? "Renseignez le nom de l'agence et un numéro WhatsApp valide."
          : "Renseignez un numéro WhatsApp valide : 9 chiffres après +243."
      );
      return;
    }
    if (!acceptedTerms) {
      setError("Acceptez les conditions d'utilisation pour continuer.");
      return;
    }
    try {
      await onSubmit({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        city,
        neighborhood: neighborhood.trim(),
        phoneWhatsapp: isPro ? phone : "",
        agencyName: isPro ? businessName : "",
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de créer le compte.");
    }
  };

  if (step === "profile") {
    return (
      <div className="space-y-6">
        <header className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#C5A059]">Étape 1 sur 2</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-[28px]">
            Quel est votre profil ?
          </h1>
          <p className="text-sm leading-6 text-[#64748B]">
            Votre espace et vos outils sont adaptés à votre activité. Vous pourrez évoluer plus tard.
          </p>
        </header>

        <fieldset className="space-y-3">
          <legend className="sr-only">Type de compte</legend>
          {PROFILES.map(({ role: value, icon: Icon, title, subtitle, perks }) => {
            const selected = role === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => setRole(value)}
                className={`group flex w-full items-start gap-4 rounded-2xl border p-4 text-left transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 ${
                  selected
                    ? "border-[#1E3A5F] bg-[#1E3A5F]/[0.04] shadow-[0_0_0_1px_#1E3A5F]"
                    : "border-[#E2E8F0] hover:border-[#1E3A5F]/40"
                }`}
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    selected ? "bg-[#1E3A5F] text-white" : "bg-[#F1F5F9] text-[#1E3A5F]"
                  }`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0F172A]">{title}</span>
                    <span
                      className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                        selected ? "border-[#1E3A5F] bg-[#1E3A5F] text-white" : "border-[#CBD5E1]"
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-[#64748B]">{subtitle}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {perks.map((perk) => (
                      <span
                        key={perk}
                        className="rounded-full bg-[#F8FAFC] px-2 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-[#E2E8F0]"
                      >
                        {perk}
                      </span>
                    ))}
                  </span>
                </span>
              </button>
            );
          })}
        </fieldset>

        <button
          type="button"
          onClick={() => setStep("details")}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white transition hover:bg-[#162C49] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/20"
        >
          Continuer
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <p className="text-center text-sm text-[#64748B]">
          Déjà inscrit ?{" "}
          <button type="button" onClick={onLogin} className="font-bold text-[#1E3A5F] hover:underline">
            Se connecter
          </button>
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <button
          type="button"
          onClick={() => setStep("profile")}
          className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[#1E3A5F] hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Changer de profil
        </button>
        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#C5A059]">Étape 2 sur 2</p>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">Vos informations</h1>
          <p className="inline-flex items-center gap-2 rounded-full bg-[#F1F5F9] px-3 py-1 text-xs font-semibold text-[#1E3A5F]">
            <profile.icon className="h-3.5 w-3.5" aria-hidden="true" />
            {profile.title}
          </p>
        </div>
      </header>

      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="register-name" className="text-sm font-semibold text-[#0F172A]">
            Nom complet
          </label>
          <div className="relative">
            <UserRound className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <input
              id="register-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              autoComplete="name"
              placeholder="Prénom et nom"
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        {isPro && (
          <div className="space-y-1.5">
            <label htmlFor="register-agency" className="text-sm font-semibold text-[#0F172A]">
              {role === "agency" ? "Nom de l'agence" : "Nom affiché sur vos annonces"}
            </label>
            <input
              id="register-agency"
              value={agencyName}
              onChange={(event) => setAgencyName(event.target.value)}
              autoComplete="organization"
              placeholder={role === "agency" ? "Ex. Horizon Immo" : "Facultatif — votre nom par défaut"}
              className={inputClass}
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor="register-email" className="text-sm font-semibold text-[#0F172A]">
            Adresse e-mail
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
            <input
              id="register-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="vous@exemple.com"
              className={`${inputClass} pl-10`}
            />
          </div>
        </div>

        <div className={`grid gap-3 ${isPro ? "sm:grid-cols-2" : ""}`}>
          <div className="space-y-1.5">
            <label htmlFor="register-city" className="text-sm font-semibold text-[#0F172A]">
              Ville
            </label>
            <select
              id="register-city"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              className={inputClass}
            >
              {DRC_CITIES.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </div>
          {isPro && (
            <div className="space-y-1.5">
              <label htmlFor="register-neighborhood" className="text-sm font-semibold text-[#0F172A]">
                Commune / quartier
              </label>
              <input
                id="register-neighborhood"
                value={neighborhood}
                onChange={(event) => setNeighborhood(event.target.value)}
                autoComplete="address-level3"
                placeholder="Ex. Gombe"
                className={inputClass}
              />
            </div>
          )}
        </div>

        {isPro && (
          <PhoneNumberField
            id="register-phone"
            label="Numéro WhatsApp professionnel"
            value={phone}
            onChange={setPhone}
          />
        )}

        <div className="space-y-2">
          <label htmlFor="register-password" className="text-sm font-semibold text-[#0F172A]">
            Mot de passe
          </label>
          <div className="relative">
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              autoComplete="new-password"
              placeholder="10 caractères minimum"
              className={`${inputClass} pr-12`}
            />
            <button
              type="button"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {password && (
            <div className="flex items-center gap-3" aria-live="polite">
              <div className="flex flex-1 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className={`h-1.5 flex-1 rounded-full ${
                      strength >= level ? (strength >= 3 ? "bg-[#16A34A]" : "bg-amber-500") : "bg-slate-200"
                    }`}
                  />
                ))}
              </div>
              <span className="text-xs font-medium text-[#64748B]">
                {strength <= 1 ? "Faible" : strength <= 2 ? "Moyen" : "Fort"}
              </span>
            </div>
          )}
          <input
            id="register-password-confirm"
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            autoComplete="new-password"
            aria-label="Confirmer le mot de passe"
            placeholder="Confirmez le mot de passe"
            className={inputClass}
          />
        </div>

        <label className="flex cursor-pointer items-start gap-3 text-xs leading-5 text-[#475569]">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(event) => setAcceptedTerms(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-[#CBD5E1] accent-[#1E3A5F]"
          />
          <span>
            J&apos;accepte les{" "}
            <Link prefetch={false} href="/conditions" className="font-semibold text-[#1E3A5F] underline underline-offset-2">
              conditions d&apos;utilisation
            </Link>{" "}
            et la{" "}
            <Link prefetch={false} href="/confidentialite" className="font-semibold text-[#1E3A5F] underline underline-offset-2">
              politique de confidentialité
            </Link>
            .
          </span>
        </label>

        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-[#DC2626]" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white transition hover:bg-[#162C49] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? "Création en cours..." : "Créer mon compte"}
        </button>
        <p className="text-center text-xs text-[#64748B]">
          {isPro && whatsappOtp
            ? "Un code de vérification sera envoyé sur votre WhatsApp."
            : "Un code de vérification sera envoyé à votre adresse e-mail."}
        </p>
      </form>
    </div>
  );
}
