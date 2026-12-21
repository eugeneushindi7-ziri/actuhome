"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useActuHome } from "@/context/ActuHomeContext";
import { OnboardingShell } from "@/components/onboarding/OnboardingShell";

export default function OnboardingPage() {
  const router = useRouter();
  const { currentUser, isLoading } = useActuHome();

  useEffect(() => {
    if (isLoading) return;
    if (!currentUser) {
      router.replace("/connexion?redirectTo=%2Fonboarding");
      return;
    }
    if (currentUser.onboardingCompleted !== false) {
      router.replace(
        currentUser.role === "agency" || currentUser.role === "seller"
          ? "/vendeur"
          : "/"
      );
    }
  }, [currentUser, isLoading, router]);

  if (
    isLoading ||
    !currentUser ||
    currentUser.onboardingCompleted !== false
  ) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC]">
        <span className="h-6 w-6 animate-spin rounded-full border-2 border-[#1E3A5F]/20 border-t-[#1E3A5F]" />
        <span className="sr-only">Chargement de votre compte</span>
      </div>
    );
  }
  return <OnboardingShell user={currentUser} />;
}
