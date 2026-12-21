"use client";

import { FormEvent, useState } from "react";
import { ArrowLeft, Loader2, Mail, Phone } from "lucide-react";
import { OtpVerification } from "@/components/auth/OtpVerification";
import { PhoneNumberField } from "@/components/auth/PhoneNumberField";

type RecoveryStep = "request" | "check-email" | "verify" | "reset" | "success";

async function postRecovery(body: Record<string, string>) {
  const response = await fetch("/api/auth/recovery", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "La récupération a échoué. Réessayez.");
  }
  return data;
}

function passwordStrength(password: string): number {
  return [
    password.length >= 10,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

interface ForgotPasswordFormProps {
  onBackToLogin: () => void;
}

export function ForgotPasswordForm({
  onBackToLogin,
}: ForgotPasswordFormProps) {
  const [step, setStep] = useState<RecoveryStep>("request");
  const [method, setMethod] = useState<"email" | "phone">("email");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [devCode, setDevCode] = useState<string>();
  const [developmentLink, setDevelopmentLink] = useState<string>();
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const identifier = method === "email" ? email.trim().toLowerCase() : phone;
  const channel = method === "email" ? "email" : "whatsapp";
  const strength = passwordStrength(password);

  const requestCode = async (): Promise<string | undefined> => {
    const result = await postRecovery({ action: "request", identifier });
    setDevCode(result.developmentCode);
    setStep("verify");
    return result.developmentCode;
  };

  const handleRequest = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (
      method === "email" &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)
    ) {
      setError("Veuillez entrer une adresse e-mail valide.");
      return;
    }
    if (method === "phone" && identifier.replace(/\D/g, "").length < 8) {
      setError("Veuillez entrer un numéro de téléphone valide.");
      return;
    }
    setLoading(true);
    try {
      const result = await postRecovery({ action: "request", identifier });
      if (method === "email") {
        setDevelopmentLink(result.developmentLink);
        setStep("check-email");
      } else {
        setDevCode(result.developmentCode);
        setStep("verify");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible d'envoyer le code.");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (code: string) => {
    const result = await postRecovery({
      action: "verify",
      identifier,
      code,
    });
    setResetToken(result.resetToken);
    setStep("reset");
  };

  const resetPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 10) {
      setError("Choisissez un mot de passe d'au moins 10 caractères.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    setLoading(true);
    try {
      await postRecovery({
        action: "reset",
        identifier,
        resetToken,
        password,
      });
      setStep("success");
      window.setTimeout(onBackToLogin, 1800);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Impossible de modifier le mot de passe.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <button
          type="button"
          onClick={onBackToLogin}
          className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-[#1E3A5F] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour à la connexion
        </button>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
          {step === "success" ? "Mot de passe modifié" : "Récupérer votre compte"}
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          {step === "request" &&
            "Nous vous enverrons un lien par e-mail ou un code par WhatsApp."}
          {step === "check-email" &&
            "Si un compte correspond à cette adresse, un lien de réinitialisation a été envoyé."}
          {step === "verify" &&
            "Saisissez le code à 6 chiffres pour sécuriser votre compte."}
          {step === "reset" &&
            "Choisissez un nouveau mot de passe sécurisé pour votre compte."}
          {step === "success" &&
            "Votre mot de passe est à jour. Vous allez être redirigé vers la connexion."}
        </p>
      </header>

      {step === "request" && (
        <form onSubmit={handleRequest} className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F8FAFC] p-1">
            <button
              type="button"
              aria-pressed={method === "email"}
              onClick={() => setMethod("email")}
              className={`flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${
                method === "email" ? "bg-white text-[#1E3A5F] shadow-sm" : "text-[#64748B]"
              }`}
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              E-mail
            </button>
            <button
              type="button"
              aria-pressed={method === "phone"}
              onClick={() => setMethod("phone")}
              className={`flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold ${
                method === "phone" ? "bg-white text-[#1E3A5F] shadow-sm" : "text-[#64748B]"
              }`}
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              WhatsApp
            </button>
          </div>
          {method === "email" ? (
            <div className="space-y-1.5">
              <label htmlFor="recovery-email" className="text-sm font-semibold text-[#0F172A]">
                Adresse e-mail
              </label>
              <input
                id="recovery-email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
                autoComplete="email"
                className="h-12 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm outline-none focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
              />
            </div>
          ) : (
            <PhoneNumberField
              id="recovery-phone"
              label="Numéro WhatsApp"
              value={phone}
              onChange={setPhone}
            />
          )}
          {error && <p className="text-sm text-[#DC2626]" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Envoyer le code
          </button>
        </form>
      )}

      {step === "verify" && (
        <OtpVerification
          destination={identifier}
          channel={channel}
          developmentCode={devCode}
          onVerify={verifyCode}
          onResend={requestCode}
        />
      )}

      {step === "check-email" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-sm leading-6 text-[#64748B]" role="status">
            Consultez votre boîte de réception et ouvrez le lien de réinitialisation. Pensez à vérifier vos courriers indésirables.
          </div>
          {developmentLink && (
            <a
              href={developmentLink}
              className="flex min-h-12 items-center justify-center rounded-xl border border-[#1E3A5F] px-4 text-sm font-bold text-[#1E3A5F] hover:bg-[#F8FAFC]"
            >
              Ouvrir le lien de test local
            </a>
          )}
        </div>
      )}

      {step === "reset" && (
        <form onSubmit={resetPassword} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="recovery-password" className="text-sm font-semibold text-[#0F172A]">
              Nouveau mot de passe
            </label>
            <input
              id="recovery-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              minLength={10}
              required
              className="h-12 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm outline-none focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
            <div className="flex gap-1" aria-label="Force du mot de passe">
              {[1, 2, 3, 4].map((level) => (
                <span
                  key={level}
                  className={`h-1.5 flex-1 rounded-full ${
                    strength >= level
                      ? strength >= 3
                        ? "bg-[#16A34A]"
                        : "bg-amber-500"
                      : "bg-slate-200"
                  }`}
                />
              ))}
            </div>
            <p className="text-xs text-[#64748B]">
              {strength <= 1 ? "Faible" : strength <= 2 ? "Moyen" : "Fort"}
            </p>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="recovery-confirm" className="text-sm font-semibold text-[#0F172A]">
              Confirmer le mot de passe
            </label>
            <input
              id="recovery-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              minLength={10}
              required
              className="h-12 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm outline-none focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
          </div>
          {error && <p className="text-sm text-[#DC2626]" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Confirmer le nouveau mot de passe
          </button>
        </form>
      )}

      {step === "success" && (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800" role="status">
          Votre mot de passe a bien été modifié.
        </div>
      )}
    </div>
  );
}
