"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2, MailX } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";

function UnsubscribeContent() {
  const params = useSearchParams();
  const u = params.get("u") || "";
  const t = params.get("t") || "";
  const [state, setState] = useState<"idle" | "loading" | "unsubscribed" | "resubscribed" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(resubscribe: boolean) {
    setState("loading");
    setError("");
    try {
      const response = await fetch("/api/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ u, t, resubscribe }),
      });
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) throw new Error(payload.error || "Action impossible.");
      setState(resubscribe ? "resubscribed" : "unsubscribed");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action impossible.");
      setState("error");
    }
  }

  const invalid = !u || !t;

  return (
    <div className="mx-auto max-w-lg px-4 pt-12 pb-16">
      <div className="rounded-3xl border border-slate-200/80 bg-white p-7 text-center shadow-sm sm:p-9">
        {state === "unsubscribed" ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">Vous êtes désabonné</h1>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">
              Vous ne recevrez plus nos actualités ni nos offres. Les e-mails importants liés à votre compte
              (sécurité, paiements) continueront de vous parvenir.
            </p>
            <button
              type="button"
              onClick={() => void submit(true)}
              className="mt-6 text-sm font-bold text-[#1E3A5F] underline"
            >
              Je me suis trompé : me réabonner
            </button>
          </>
        ) : state === "resubscribed" ? (
          <>
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-500" />
            <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">C&apos;est noté !</h1>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">Vous recevrez à nouveau nos actualités et nos offres.</p>
          </>
        ) : (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-[#1E3A5F]">
              <MailX className="h-7 w-7" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">Se désabonner des actualités</h1>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">
              {invalid
                ? "Ce lien de désabonnement est incomplet. Utilisez le lien présent en bas de nos e-mails."
                : "Vous ne recevrez plus les nouveautés et les promotions ActuHome par e-mail."}
            </p>
            {error && <p className="mt-3 text-sm font-semibold text-rose-600">{error}</p>}
            {!invalid && (
              <button
                type="button"
                disabled={state === "loading"}
                onClick={() => void submit(false)}
                className="mt-6 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-6 text-sm font-bold text-white disabled:opacity-60"
              >
                {state === "loading" && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirmer le désabonnement
              </button>
            )}
          </>
        )}
        <div className="mt-6">
          <Link prefetch={false} href="/" className="text-xs font-semibold text-[#64748B] hover:underline">
            Retour à ActuHome
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function UnsubscribePage() {
  return (
    <AppShell>
      <Suspense fallback={<div className="mx-auto mt-12 h-64 max-w-lg animate-pulse rounded-3xl bg-slate-200/70" />}>
        <UnsubscribeContent />
      </Suspense>
    </AppShell>
  );
}
