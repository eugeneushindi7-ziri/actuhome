"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthExperience } from "@/components/auth/AuthExperience";
import { AuthLayout } from "@/components/auth/AuthLayout";

/** « ?vue=inscription » ouvre directement l'onglet Inscription (liens de l'application mobile). */
function AuthExperienceFromUrl() {
  const view = useSearchParams().get("vue") === "inscription" ? "register" : "login";
  return <AuthExperience key={view} defaultView={view} />;
}

export function AuthPage() {
  return (
    <AuthLayout>
      <Suspense
        fallback={
          <div
            className="h-96 animate-pulse rounded-2xl bg-slate-100"
            aria-label="Chargement"
          />
        }
      >
        <AuthExperienceFromUrl />
      </Suspense>
    </AuthLayout>
  );
}
