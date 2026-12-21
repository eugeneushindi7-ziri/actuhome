"use client";

import { AnimatePresence, motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActuHomeLogo } from "@/components/ActuHomeLogo";
import { UserProfile } from "@/types/actuhome";
import {
  OnboardingDraft,
  OnboardingRole,
  SavedOnboardingDraft,
} from "@/types/onboarding";
import { AnimatedStepper } from "./AnimatedStepper";
import { LivePropertyPreviewCard } from "./LivePropertyPreviewCard";
import { StepIdentity } from "./StepIdentity";
import { StepReview } from "./StepReview";
import { StepRoleSelect } from "./StepRoleSelect";
import { StepTrustBadge } from "./StepTrustBadge";
import { StepWhatsApp } from "./StepWhatsApp";
import {
  createInitialOnboardingDraft,
  getOnboardingSteps,
  validateOnboardingStep,
} from "./onboarding-utils";

interface OnboardingShellProps {
  user: UserProfile;
}

type SaveStatus = "idle" | "saving" | "saved" | "error";

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isDraft(value: unknown): value is OnboardingDraft {
  if (!isRecord(value)) return false;
  return (
    (value.role === null ||
      value.role === "client" ||
      value.role === "seller" ||
      value.role === "agency") &&
    typeof value.clientCity === "string" &&
    typeof value.displayName === "string" &&
    typeof value.agencyName === "string" &&
    typeof value.city === "string" &&
    typeof value.whatsappNumber === "string" &&
    Array.isArray(value.clientPropertyTypes) &&
    Array.isArray(value.propertyTypes) &&
    Array.isArray(value.specialties) &&
    Array.isArray(value.neighborhoods) &&
    Array.isArray(value.availabilityDays) &&
    typeof value.acceptedCharter === "boolean" &&
    typeof value.badgeDeferred === "boolean"
  );
}

function isSavedDraft(value: unknown): value is SavedOnboardingDraft {
  return (
    isRecord(value) &&
    isDraft(value.draft) &&
    typeof value.currentStep === "number" &&
    typeof value.savedAt === "number"
  );
}

export function OnboardingShell({ user }: OnboardingShellProps) {
  const router = useRouter();
  const storageKey = `actuhome:onboarding:${user.id}:v1`;
  const [draft, setDraft] = useState<OnboardingDraft>(() =>
    createInitialOnboardingDraft(user)
  );
  const [currentStep, setCurrentStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [hydrated, setHydrated] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
  const [syncError, setSyncError] = useState("");
  const [stepError, setStepError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [celebrating, setCelebrating] = useState(false);
  const steps = useMemo(() => getOnboardingSteps(draft.role), [draft.role]);
  const activeStep = steps[currentStep] ?? steps[0];
  const professionalPreview =
    draft.role !== null && draft.role !== "client" && currentStep > 0;

  useEffect(() => {
    let active = true;
    const localSaved = (() => {
      try {
        const raw = window.localStorage.getItem(storageKey);
        const parsed: unknown = raw ? JSON.parse(raw) : null;
        return isSavedDraft(parsed) ? parsed : null;
      } catch {
        return null;
      }
    })();

    const restore = async () => {
      try {
        const response = await fetch("/api/auth/onboarding", {
          cache: "no-store",
        });
        if (response.status === 401) {
          window.location.replace("/connexion?redirectTo=%2Fonboarding");
          return;
        }
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          throw new Error(result.error || "Chargement du brouillon impossible.");
        }
        const result = await response.json();
        const remoteSaved: unknown = result.savedDraft;
        const saved =
          isSavedDraft(localSaved) &&
          (!isSavedDraft(remoteSaved) || localSaved.savedAt > remoteSaved.savedAt)
            ? localSaved
            : isSavedDraft(remoteSaved)
              ? remoteSaved
              : null;
        if (!active) return;
        if (saved) {
          setDraft(saved.draft);
          const availableSteps = getOnboardingSteps(saved.draft.role);
          setCurrentStep(
            Math.min(Math.max(0, saved.currentStep), availableSteps.length - 1)
          );
        }
        setHydrated(true);
      } catch (reason) {
        if (!active) return;
        setHydrated(true);
        setSyncError(
          reason instanceof Error
            ? reason.message
            : "Impossible de charger votre progression."
        );
      }
    };

    void restore();
    return () => {
      active = false;
    };
  }, [storageKey]);

  useEffect(() => {
    if (!hydrated || submitting || celebrating) return;
    const saved: SavedOnboardingDraft = {
      draft,
      currentStep,
      savedAt: Date.now(),
    };
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch (reason) {
      console.error("Impossible de sauvegarder le brouillon localement.", reason);
      setSyncError("Le stockage local est indisponible sur cet appareil.");
    }

    const timeout = window.setTimeout(async () => {
      setSaveStatus("saving");
      try {
        const response = await fetch("/api/auth/onboarding", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draft, currentStep }),
        });
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Sauvegarde du brouillon impossible.");
        }
        setSaveStatus("saved");
        setSyncError("");
      } catch (reason) {
        setSaveStatus("error");
        setSyncError(
          reason instanceof Error
            ? reason.message
            : "Impossible de synchroniser votre progression."
        );
      }
    }, 650);
    return () => window.clearTimeout(timeout);
  }, [celebrating, currentStep, draft, hydrated, storageKey, submitting]);

  const updateDraft = useCallback((patch: Partial<OnboardingDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setStepError("");
  }, []);

  const goToStep = useCallback(
    (index: number) => {
      if (index < 0 || index >= steps.length || index >= currentStep) return;
      setDirection(-1);
      setCurrentStep(index);
      setStepError("");
    },
    [currentStep, steps.length]
  );

  const goBack = () => {
    if (currentStep > 0) {
      setDirection(-1);
      setCurrentStep((index) => Math.max(0, index - 1));
      setStepError("");
    } else {
      router.push("/");
    }
  };

  const finishOnboarding = async () => {
    setSubmitting(true);
    setStepError("");
    try {
      const response = await fetch("/api/auth/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draft }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Impossible d'activer votre espace.");
      }
      setCelebrating(true);
      window.setTimeout(() => {
        try {
          window.localStorage.removeItem(storageKey);
        } catch (reason) {
          console.error("Impossible de supprimer le brouillon local.", reason);
        }
        const requested = new URLSearchParams(window.location.search).get("redirectTo");
        const isSafeRedirect =
          requested?.startsWith("/") &&
          !requested.startsWith("//") &&
          !requested.includes("\\") &&
          !requested.startsWith("/connexion") &&
          !requested.startsWith("/login") &&
          !requested.startsWith("/onboarding") &&
          new URL(requested, window.location.origin).origin === window.location.origin;
        window.location.replace(
          isSafeRedirect && requested ? requested : result.destination
        );
      }, 1200);
    } catch (reason) {
      setStepError(
        reason instanceof Error
          ? reason.message
          : "Impossible d'activer votre espace pour le moment."
      );
      setSubmitting(false);
    }
  };

  const goNext = () => {
    const validation = validateOnboardingStep(draft, activeStep.id);
    if (validation) {
      setStepError(validation);
      return;
    }
    if (currentStep < steps.length - 1) {
      setDirection(1);
      setCurrentStep((index) => index + 1);
      setStepError("");
      return;
    }
    void finishOnboarding();
  };

  const renderStep = () => {
    if (activeStep.id === "role") {
      return (
        <StepRoleSelect
          role={draft.role}
          onSelect={(role: OnboardingRole) => updateDraft({ role })}
        />
      );
    }
    if (activeStep.id === "identity") {
      return (
        <StepIdentity
          draft={draft}
          userAvatarUrl={user.avatarUrl}
          onChange={updateDraft}
        />
      );
    }
    if (activeStep.id === "whatsapp") {
      return (
        <StepWhatsApp
          draft={draft}
          error={stepError.includes("WhatsApp") ? stepError : undefined}
          onChange={updateDraft}
        />
      );
    }
    if (activeStep.id === "trust") {
      return <StepTrustBadge draft={draft} onChange={updateDraft} />;
    }
    return (
      <StepReview
        draft={draft}
        steps={steps}
        userAvatarUrl={user.avatarUrl}
        onEdit={goToStep}
        onChange={updateDraft}
      />
    );
  };

  if (!hydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <div className="flex items-center gap-3 text-sm font-semibold text-[#64748B]">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#1E3A5F]/20 border-t-[#1E3A5F]" />
          Chargement de votre progression...
        </div>
      </div>
    );
  }

  return (
    <div className="onboarding-shell min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-7">
        <ActuHomeLogo size={36} subtitle="Votre projet immobilier, en direct" />
        <div className="flex items-center gap-3">
          <p
            className="hidden text-xs font-medium text-[#64748B] sm:block"
            role="status"
            aria-live="polite"
          >
            {saveStatus === "saving"
              ? "Enregistrement..."
              : saveStatus === "saved"
                ? "Brouillon enregistré"
                : saveStatus === "error"
                  ? "À synchroniser"
                  : ""}
          </p>
          <Link prefetch={false}
            href="/"
            className="hidden min-h-10 items-center rounded-xl px-3 text-sm font-semibold text-slate-500 transition hover:bg-white hover:text-[#1E3A5F] sm:inline-flex"
          >
            Quitter
          </Link>
        </div>
      </div>

      <AnimatedStepper
        steps={steps}
        currentStep={currentStep}
        onStepSelect={goToStep}
        onBack={goBack}
      />

      <main className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-7 sm:pt-10">
        <div
          className={`mx-auto grid items-start gap-8 ${
            professionalPreview
              ? "max-w-6xl lg:grid-cols-[minmax(0,1.12fr)_minmax(320px,.78fr)] lg:gap-12"
              : "max-w-3xl"
          }`}
        >
          <div className="min-w-0">
            {syncError && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
              >
                {syncError}
              </div>
            )}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={activeStep.id}
                initial={{
                  opacity: 0,
                  x: direction > 0 ? 24 : -24,
                }}
                animate={{ opacity: 1, x: 0 }}
                exit={{
                  opacity: 0,
                  x: direction > 0 ? -24 : 24,
                }}
                transition={{
                  duration: 0.25,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                {renderStep()}
              </motion.div>
            </AnimatePresence>

            {stepError && (
              <p
                role="alert"
                className="mt-5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-sm font-medium text-[#DC2626]"
              >
                {stepError}
              </p>
            )}

            <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-200 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-center text-xs text-[#64748B] sm:text-left">
                {draft.role === "client"
                  ? "Gratuit · Vous pourrez modifier vos critères plus tard."
                  : "Votre progression est sauvegardée automatiquement."}
              </p>
              <button
                type="button"
                onClick={goNext}
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-6 text-sm font-bold text-white shadow-sm transition hover:bg-[#17304f] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
              >
                {submitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    Activation en cours...
                  </>
                ) : currentStep === steps.length - 1 ? (
                  draft.role === "client"
                    ? "Terminer et découvrir ActuHome"
                    : "Activer mon espace professionnel"
                ) : (
                  <>
                    Continuer
                    <span aria-hidden="true">→</span>
                  </>
                )}
              </button>
            </div>

            <p className="mt-6 text-center text-xs leading-5 text-slate-400">
              Vos informations de profil ne sont jamais publiées sans votre accord.
            </p>
          </div>

          {professionalPreview && (
            <div className="hidden min-w-0 lg:block">
              <LivePropertyPreviewCard
                draft={draft}
                userAvatarUrl={user.avatarUrl}
              />
            </div>
          )}
        </div>
      </main>

      {celebrating && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-white/95 px-6 backdrop-blur-sm"
          role="status"
          aria-live="assertive"
        >
          <div className="relative text-center">
            {Array.from({ length: 16 }, (_, index) => {
              const colors = ["#1E3A5F", "#16A34A", "#EAB308"];
              const angle = (index / 16) * Math.PI * 2;
              return (
                <motion.span
                  key={index}
                  aria-hidden="true"
                  className="absolute left-1/2 top-1/2 h-2 w-1.5 rounded-sm"
                  style={{ backgroundColor: colors[index % colors.length] }}
                  initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }}
                  animate={{
                    x: Math.cos(angle) * 145,
                    y: Math.sin(angle) * 120,
                    opacity: [0, 1, 0],
                    rotate: 240,
                  }}
                  transition={{ duration: 1.1, delay: index * 0.012, ease: "easeOut" }}
                />
              );
            })}
            <motion.div
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 240, damping: 17 }}
              className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-4xl font-bold text-[#16A34A]"
              aria-hidden="true"
            >
              ✓
            </motion.div>
            <motion.h2
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.12, duration: 0.3 }}
              className="mt-6 max-w-sm text-2xl font-bold tracking-tight text-[#0F172A]"
            >
              Bienvenue sur ActuHome, votre espace est prêt !
            </motion.h2>
          </div>
        </div>
      )}
    </div>
  );
}
