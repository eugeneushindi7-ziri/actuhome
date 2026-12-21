"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";

interface ResetLink {
  userId: string;
  token: string;
}

function getPasswordStrength(password: string): number {
  return [
    password.length >= 10,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
}

export function ResetPasswordPage() {
  const router = useRouter();
  const [resetLink, setResetLink] = useState<ResetLink | null>(null);
  const [invalidLink, setInvalidLink] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [complete, setComplete] = useState(false);
  const strength = getPasswordStrength(password);
  useEffect(() => {
    if (resetLink || invalidLink) return;
    const params = new URLSearchParams(window.location.hash.slice(1));
    const userId = params.get("user");
    const token = params.get("token");
    if (!userId || !token) {
      setInvalidLink(true);
      return;
    }
    setResetLink({ userId, token });
    window.history.replaceState(null, "", "/reinitialiser");
  }, [invalidLink, resetLink]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    if (password.length < 10) {
      setError("Choisissez un mot de passe d'au moins 10 caractères.");
      return;
    }
    if (password !== confirmation) {
      setError("Les mots de passe ne correspondent pas.");
      return;
    }
    if (!resetLink) return;

    setLoading(true);
    try {
      const response = await fetch("/api/auth/recovery", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset",
          userId: resetLink.userId,
          resetToken: resetLink.token,
          password,
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Le lien a expiré. Recommencez.");
      }
      setComplete(true);
      window.setTimeout(() => router.replace("/login?reset=1"), 1600);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Impossible de modifier le mot de passe."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <p className="text-sm font-bold text-[#1E3A5F]">Sécurité du compte</p>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0F172A]">
          Nouveau mot de passe
        </h1>
        <p className="text-sm leading-6 text-[#64748B]">
          Choisissez un mot de passe fort pour protéger votre compte ActuHome.
        </p>
      </header>

      {complete ? (
        <div className="rounded-2xl border border-green-200 bg-green-50 p-4 text-sm text-green-800" role="status">
          Mot de passe modifié. Redirection vers la connexion…
        </div>
      ) : invalidLink ? (
        <div className="space-y-4">
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-[#DC2626]" role="alert">
            Ce lien est invalide ou incomplet. Demandez un nouveau lien de récupération.
          </p>
          <button
            type="button"
            onClick={() => router.replace("/login")}
            className="h-12 w-full rounded-xl bg-[#1E3A5F] text-sm font-bold text-white"
          >
            Retour à la connexion
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="reset-password" className="text-sm font-semibold text-[#0F172A]">
              Nouveau mot de passe
            </label>
            <input
              id="reset-password"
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
            <label htmlFor="reset-password-confirm" className="text-sm font-semibold text-[#0F172A]">
              Confirmer le mot de passe
            </label>
            <input
              id="reset-password-confirm"
              type="password"
              autoComplete="new-password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              minLength={10}
              required
              className="h-12 w-full rounded-xl border border-[#E2E8F0] px-3 text-sm outline-none focus:border-[#1E3A5F] focus:ring-4 focus:ring-[#1E3A5F]/10"
            />
          </div>
          {error && <p className="text-sm text-[#DC2626]" role="alert">{error}</p>}
          <button
            type="submit"
            disabled={loading || !resetLink}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] text-sm font-bold text-white disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            Confirmer le nouveau mot de passe
          </button>
        </form>
      )}
    </div>
  );
}
