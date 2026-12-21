"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useActuHome } from "@/context/ActuHomeContext";
import { isSupabaseConfigured } from "@/lib/supabase";
import { AuthDeliveryChannel } from "@/lib/auth-delivery";
import { UserProfile } from "@/types/actuhome";
import { ForgotPasswordForm } from "@/components/auth/ForgotPasswordForm";
import { LoginForm } from "@/components/auth/LoginForm";
import { OtpVerification } from "@/components/auth/OtpVerification";
import { RegisterForm, RegisterPayload } from "@/components/auth/RegisterForm";

type AuthView =
  | "login"
  | "register"
  | "register-otp"
  | "forgot";

interface PendingVerification {
  target: string;
  destination: string;
  channel: AuthDeliveryChannel;
  developmentCode?: string;
}

interface AuthExperienceProps {
  defaultView?: "login" | "register";
  onSuccess?: () => void;
}

async function readResponse(response: Response) {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "Une erreur est survenue. Veuillez réessayer.");
  }
  return data;
}

function getPostLoginPath(user: UserProfile): string {
  const requestedPath = new URLSearchParams(window.location.search).get("redirectTo");
  const safeRequestedPath =
    requestedPath?.startsWith("/") &&
    !requestedPath.startsWith("//") &&
    !requestedPath.includes("\\") &&
    !requestedPath.startsWith("/connexion") &&
    requestedPath !== "/login" &&
    !requestedPath.startsWith("/login?") &&
    !requestedPath.startsWith("/onboarding")
      ? requestedPath
      : null;
  if (user.onboardingCompleted === false) {
    return safeRequestedPath
      ? `/onboarding?redirectTo=${encodeURIComponent(safeRequestedPath)}`
      : "/onboarding";
  }
  if (safeRequestedPath) return safeRequestedPath;
  if (user.role === "admin") return "/admin";
  return user.role === "agency" || user.role === "seller" ? "/vendeur" : "/";
}

function AuthTabs({
  view,
  onChange,
}: {
  view: "login" | "register";
  onChange: (view: "login" | "register") => void;
}) {
  return (
    <div role="tablist" aria-label="Connexion ou inscription" className="grid grid-cols-2 rounded-xl bg-[#F1F5F9] p-1">
      {(["login", "register"] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={view === tab}
          onClick={() => onChange(tab)}
          className={`h-10 rounded-lg text-sm font-bold transition ${
            view === tab
              ? "bg-white text-[#0F172A] shadow-sm"
              : "text-[#64748B] hover:text-[#0F172A]"
          }`}
        >
          {tab === "login" ? "Se connecter" : "Créer un compte"}
        </button>
      ))}
    </div>
  );
}

export function AuthExperience({
  defaultView = "login",
  onSuccess,
}: AuthExperienceProps) {
  const router = useRouter();
  const {
    data,
    loginWithEmail,
    continueWithGoogle,
    refresh,
    showToast,
  } = useActuHome();
  const [view, setView] = useState<AuthView>(defaultView);
  const [pendingVerification, setPendingVerification] =
    useState<PendingVerification | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const errorCode = params.get("error");
    if (params.get("reset") === "1") {
      setSuccessMessage("Votre mot de passe a été modifié. Vous pouvez vous connecter.");
    }
    const messages: Record<string, string> = {
      google_unconfigured:
        "La connexion Google n'est pas configurée pour le moment.",
      google_oauth: "La connexion Google a été annulée ou n'a pas pu être vérifiée.",
      google_token: "Google n'a pas pu confirmer votre connexion. Réessayez.",
      google_email: "Google n'a pas confirmé l'adresse e-mail de ce compte.",
      google_fail: "La connexion Google a échoué. Veuillez réessayer.",
      google_app_expired: "La connexion Google a expiré avant le retour dans l'application. Réessayez.",
      registrations_closed: "Les inscriptions sont momentanément fermées.",
      suspended:
        "Ce compte professionnel est suspendu. Contactez notre assistance à support@actuhome.app.",
    };
    if (errorCode && messages[errorCode]) setGoogleError(messages[errorCode]);
  }, []);

  const finishAuthentication = async (
    user: UserProfile,
    welcomeMessage?: string
  ) => {
    await refresh();
    if (welcomeMessage) showToast(welcomeMessage, "success");
    if (onSuccess) {
      onSuccess();
      return;
    }
    router.replace(getPostLoginPath(user));
  };

  const handleLogin = async (
    identifier: string,
    password: string,
    rememberMe: boolean
  ) => {
    const result = await loginWithEmail(identifier, password, rememberMe);
    await finishAuthentication(result.user);
  };

  const handleRegister = async (payload: RegisterPayload) => {
    setLoading(true);
    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await readResponse(response);
      setPendingVerification({
        target:
          result.channel === "whatsapp" ? payload.phoneWhatsapp : payload.email,
        destination: result.destination,
        channel: result.channel,
        developmentCode: result.developmentCode,
      });
      setView("register-otp");
    } finally {
      setLoading(false);
    }
  };

  const verifyRegistration = async (code: string) => {
    if (!pendingVerification) return;
    const response = await fetch("/api/auth/verification", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        target: pendingVerification.target,
        code,
      }),
    });
    const result = await readResponse(response);
    showToast(`Bienvenue sur ActuHome, ${result.user.fullName} !`, "success");
    await finishAuthentication(result.user);
  };

  const resendRegistrationCode = async (): Promise<string | undefined> => {
    if (!pendingVerification) return undefined;
    const response = await fetch("/api/auth/verification", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ target: pendingVerification.target }),
    });
    const result = await readResponse(response);
    setPendingVerification((current) =>
      current ? { ...current, developmentCode: result.developmentCode } : current
    );
    return result.developmentCode;
  };

  const handleGoogle = async () => {
    setGoogleError("");
    setLoading(true);
    try {
      await continueWithGoogle({
        email: "",
        fullName: "",
        intentRole: "client",
      });
    } catch (error) {
      setGoogleError(
        error instanceof Error ? error.message : "Connexion Google indisponible."
      );
    } finally {
      setLoading(false);
    }
  };

  const googleAvailable =
    isSupabaseConfigured || Boolean(data?.googleOAuthDirect);

  if (view === "register-otp" && pendingVerification) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setView("register")}
          className="min-h-11 text-xs font-semibold text-[#1E3A5F] hover:underline"
        >
          ← Modifier mes informations
        </button>
        <OtpVerification
          destination={pendingVerification.destination}
          channel={pendingVerification.channel}
          developmentCode={pendingVerification.developmentCode}
          onVerify={verifyRegistration}
          onResend={resendRegistrationCode}
        />
      </div>
    );
  }

  if (view === "register") {
    return (
      <div className="space-y-6">
        <AuthTabs view="register" onChange={setView} />
        <RegisterForm
          onSubmit={handleRegister}
          onLogin={() => setView("login")}
          loading={loading}
          whatsappOtp={Boolean(data?.whatsappOtpRequired)}
        />
      </div>
    );
  }

  if (view === "forgot") {
    return <ForgotPasswordForm onBackToLogin={() => setView("login")} />;
  }

  return (
    <div className="space-y-5">
      <AuthTabs view="login" onChange={setView} />
      {successMessage && (
        <p className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800" role="status">
          {successMessage}
        </p>
      )}
      {googleError && (
        <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-[#DC2626]" role="alert">
          {googleError}
        </p>
      )}
      <LoginForm
        onSubmit={handleLogin}
        onRegister={() => setView("register")}
        onForgotPassword={() => setView("forgot")}
        onGoogle={() => void handleGoogle()}
        googleAvailable={googleAvailable}
        loading={loading}
      />
    </div>
  );
}
