"use client";

import React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

/** Page affichée quand l'administrateur a désactivé une fonctionnalité. */
export function FeatureClosed({ title, text }: { title: string; text: string }) {
  return (
    <AppShell>
      <div className="mx-auto max-w-lg px-4 pt-16">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#1E3A5F]">
            <Lock className="h-7 w-7" />
          </div>
          <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#64748B]">{text}</p>
          <Link
            prefetch={false}
            href="/"
            className="mt-6 inline-flex h-11 items-center rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white"
          >
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </AppShell>
  );
}
