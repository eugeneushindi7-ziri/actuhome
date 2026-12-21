"use client";

import { motion } from "framer-motion";
import { OnboardingStep } from "./onboarding-utils";

interface AnimatedStepperProps {
  steps: OnboardingStep[];
  currentStep: number;
  onStepSelect: (index: number) => void;
  onBack: () => void;
}

export function AnimatedStepper({
  steps,
  currentStep,
  onStepSelect,
  onBack,
}: AnimatedStepperProps) {
  const progress =
    steps.length > 0 ? ((currentStep + 1) / steps.length) * 100 : 0;
  const activeStep = steps[currentStep];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#F8FAFC]/95 backdrop-blur-xl">
      <div className="mx-auto max-w-7xl px-4 sm:px-7">
        <div className="flex items-center justify-between gap-4 py-3 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label={currentStep === 0 ? "Retour à l'accueil" : "Étape précédente"}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-lg text-slate-600 transition hover:border-[#1E3A5F] hover:text-[#1E3A5F] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15"
            >
              ←
            </button>
            <div className="min-w-0 sm:hidden">
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-[#1E3A5F]/8 px-2.5 py-1 text-xs font-bold text-[#1E3A5F]">
                  Étape {currentStep + 1} / {steps.length}
                </span>
                <span className="text-xs font-medium text-slate-500">
                  {Math.round(progress)}%
                </span>
              </div>
              <p className="mt-1 truncate text-sm font-bold text-[#0F172A]">
                {activeStep?.title}
              </p>
            </div>
            <div className="hidden sm:block">
              <p className="text-sm font-bold text-[#0F172A]">
                Configuration de votre espace
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                Vos informations sont enregistrées automatiquement.
              </p>
            </div>
          </div>
          <p className="hidden shrink-0 text-right text-xs font-semibold text-[#64748B] sm:block">
            Étape {currentStep + 1} sur {steps.length}
            <span className="mx-1.5 text-slate-300">·</span>
            {Math.round(progress)}%
          </p>
        </div>

        <div
          className="h-1 w-full overflow-hidden rounded-full bg-slate-200"
          role="progressbar"
          aria-label="Progression de l'onboarding"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress)}
        >
          <motion.div
            className="h-full rounded-full bg-[#1E3A5F]"
            animate={{ width: `${progress}%` }}
            transition={{ type: "spring", stiffness: 90, damping: 20 }}
          />
        </div>

        <nav
          aria-label="Étapes de configuration"
          className="hidden items-start justify-between gap-2 py-5 sm:flex"
        >
          {steps.map((step, index) => {
            const completed = index < currentStep;
            const active = index === currentStep;
            const canReturn = completed;
            return (
              <div
                key={step.id}
                className="relative flex min-w-0 flex-1 items-start"
              >
                {index > 0 && (
                  <div
                    className="absolute left-[-50%] top-5 h-0.5 w-full -translate-y-1/2 bg-slate-200"
                    aria-hidden="true"
                  >
                    <motion.div
                      className="h-full bg-[#16A34A]"
                      initial={false}
                      animate={{ width: completed || active ? "100%" : "0%" }}
                      transition={{ duration: 0.35, ease: "easeOut" }}
                    />
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => canReturn && onStepSelect(index)}
                  disabled={!canReturn}
                  aria-current={active ? "step" : undefined}
                  aria-label={`${step.label}${completed ? ", revenir à cette étape" : ""}`}
                  className={`relative z-10 flex min-w-0 items-center gap-2.5 rounded-xl text-left ${
                    canReturn
                      ? "cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15"
                      : "cursor-default"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold transition-all ${
                      completed
                        ? "border-[#16A34A] bg-[#16A34A] text-white"
                        : active
                          ? "border-[#1E3A5F] bg-[#1E3A5F] text-white ring-4 ring-[#1E3A5F]/15"
                          : "border-[#CBD5E1] bg-[#F1F5F9] text-[#94A3B8]"
                    }`}
                  >
                    {completed ? (
                      <motion.svg
                        viewBox="0 0 24 24"
                        className="h-5 w-5"
                        initial="hidden"
                        animate="visible"
                        aria-hidden="true"
                      >
                        <motion.path
                          d="m5 12 4 4L19 6"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          variants={{
                            hidden: { pathLength: 0 },
                            visible: { pathLength: 1 },
                          }}
                          transition={{ duration: 0.35, ease: "easeOut" }}
                        />
                      </motion.svg>
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span
                    className={`truncate text-xs font-semibold ${
                      active || completed ? "text-[#0F172A]" : "text-slate-400"
                    }`}
                  >
                    {step.label}
                  </span>
                </button>
              </div>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
