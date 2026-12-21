"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Loader2, LockKeyhole, Mail } from "lucide-react";
import { UserProfile } from "@/types/actuhome";

interface LoginFormProps {
  onSubmit: (
    identifier: string,
    password: string,
    rememberMe: boolean
  ) => Promise<void>;
  onRegister: () => void;
  onForgotPassword: () => void;
  onGoogle: () => void;
  googleAvailable: boolean;
  loading?: boolean;
  initialError?: string;
  demoUsers?: UserProfile[];
  onDemoLogin?: (userId: string) => Promise<void>;
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.27 5.48-4.78 7.18l7.73 6C44.4 37.85 46.98 31.7 46.98 24.55Z" />
      <path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.2a23.9 23.9 0 0 0 0 21.58l7.98-6.2Z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.8l-7.74-6c-2.15 1.45-4.9 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.2C6.51 42.62 14.62 48 24 48Z" />
    </svg>
  );
}

export function LoginForm({
  onSubmit,
  onRegister,
  onForgotPassword,
  onGoogle,
  googleAvailable,
  loading = false,
  initialError,
  demoUsers = [],
  onDemoLogin,
}: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [identityError, setIdentityError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [serverError, setServerError] = useState(initialError ?? "");
  const demoAccounts = [
    demoUsers.find((user) => user.role === "client"),
    demoUsers.find((user) => user.role === "agency"),
  ].filter((user): user is UserProfile => Boolean(user));

  const validate = () => {
    const identity = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity)) {
      setIdentityError("Veuillez entrer une adresse e-mail valide.");
      return null;
    }
    setIdentityError("");
    if (!password) {
      setPasswordError("Veuillez saisir votre mot de passe.");
      return null;
    }
    setPasswordError("");
    return identity;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const identity = validate();
    if (!identity) return;
    setServerError("");
    try {
      await onSubmit(identity, password, rememberMe);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : "Identifiant ou mot de passe incorrect. Veuillez réessayer."
      );
    }
  };

  const demoLogin = async (userId: string) => {
    if (!onDemoLogin) return;
    setServerError("");
    try {
      await onDemoLogin(userId);
    } catch (error) {
      setServerError(
        error instanceof Error ? error.message : "Connexion démo impossible."
      );
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-[28px]">
          Bon retour sur ActuHome
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          Particulier, vendeur ou agence : retrouvez vos favoris, vos annonces
          et votre tableau de bord.
        </p>
      </header>

      <div className="space-y-4">
        <button
          type="button"
          disabled={loading || !googleAvailable}
          onClick={onGoogle}
          title={
            googleAvailable
              ? "Continuer avec Google"
              : "La connexion Google n'est pas encore configurée"
          }
          className="flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#E2E8F0] bg-white text-sm font-bold text-[#0F172A] transition hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/10 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <GoogleMark />
          Continuer avec Google
        </button>

        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-[#E2E8F0]" />
          <span className="text-xs font-medium text-[#64748B]">ou</span>
          <span className="h-px flex-1 bg-[#E2E8F0]" />
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-[#DC2626]"
        >
          {serverError}
        </div>
      )}

      <form onSubmit={submit} noValidate className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="login-email" className="text-sm font-semibold text-[#0F172A]">
            Adresse e-mail
          </label>
          <div className="relative">
            <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setIdentityError("");
              }}
              aria-invalid={Boolean(identityError)}
              aria-describedby={identityError ? "login-identity-error" : undefined}
              placeholder="vous@exemple.com"
              className="h-12 w-full rounded-xl border border-[#E2E8F0] pl-10 pr-3 text-sm outline-none transition placeholder:text-[#64748B] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
          </div>
        </div>

        {identityError && (
          <p id="login-identity-error" className="-mt-3 text-xs text-[#DC2626]" role="alert">
            {identityError}
          </p>
        )}

        <div className="space-y-1.5">
          <label htmlFor="login-password" className="text-sm font-semibold text-[#0F172A]">
            Mot de passe
          </label>
          <div className="relative">
            <LockKeyhole className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#64748B]" aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                setPasswordError("");
              }}
              aria-invalid={Boolean(passwordError)}
              aria-describedby={passwordError ? "login-password-error" : undefined}
              placeholder="Votre mot de passe"
              className="h-12 w-full rounded-xl border border-[#E2E8F0] pl-10 pr-12 text-sm outline-none transition placeholder:text-[#64748B] focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
            <button
              type="button"
              aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
              onClick={() => setShowPassword((value) => !value)}
              className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#64748B] hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {passwordError && (
            <p id="login-password-error" className="text-xs text-[#DC2626]" role="alert">
              {passwordError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-[#64748B]">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(event) => setRememberMe(event.target.checked)}
              className="h-4 w-4 rounded border-[#E2E8F0] accent-[#1E3A5F]"
            />
            Rester connecté
          </label>
          <button
            type="button"
            onClick={onForgotPassword}
            className="min-h-11 font-semibold text-[#1E3A5F] hover:underline"
          >
            Mot de passe oublié ?
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white transition hover:bg-[#162C49] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/20 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {loading ? "Connexion en cours..." : "Se connecter"}
        </button>
      </form>

      {demoUsers.length > 0 && onDemoLogin && (
        <section className="space-y-2 border-t border-slate-100 pt-4">
          <p className="text-xs font-semibold text-[#64748B]">
            Comptes de démonstration (développement uniquement)
          </p>
          <div className="flex flex-wrap gap-2">
            {demoAccounts.map((user) => (
                <button
                  type="button"
                  key={user.id}
                  disabled={loading}
                  onClick={() => void demoLogin(user.id)}
                  className="min-h-10 rounded-lg border border-[#E2E8F0] px-3 text-xs font-semibold text-[#1E3A5F] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  {user.role === "agency" ? "Agence vérifiée" : "Client"} ·{" "}
                  {user.fullName.split(" ")[0]}
                </button>
              ))}
          </div>
        </section>
      )}

      <p className="text-center text-sm text-[#64748B]">
        Pas encore de compte ?{" "}
        <button
          type="button"
          onClick={onRegister}
          className="font-bold text-[#1E3A5F] hover:underline"
        >
          Créer un compte
        </button>
      </p>

      <p className="text-center text-[11px] leading-5 text-[#64748B]">
        En continuant, vous acceptez nos{" "}
        <Link prefetch={false} href="/conditions" className="underline underline-offset-2">
          Conditions d&apos;utilisation
        </Link>{" "}
        et notre{" "}
        <Link prefetch={false} href="/confidentialite" className="underline underline-offset-2">
          Politique de confidentialité
        </Link>
        .
      </p>
    </div>
  );
}
