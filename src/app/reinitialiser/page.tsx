"use client";

import { Suspense } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { ResetPasswordPage } from "@/components/auth/ResetPasswordPage";

export default function ResetPasswordRoute() {
  return (
    <AuthLayout>
      <Suspense
        fallback={
          <div
            className="h-80 animate-pulse rounded-2xl bg-slate-100"
            aria-label="Chargement"
          />
        }
      >
        <ResetPasswordPage />
      </Suspense>
    </AuthLayout>
  );
}
