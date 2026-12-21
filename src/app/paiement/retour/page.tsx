"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Smartphone,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { formatMoneyMinor } from "@/lib/monetization";
import { useActuHome } from "@/context/ActuHomeContext";

type PaymentStatus = {
  reference: string;
  offer: string;
  amountCents: number;
  currency: string;
  status: "pending" | "paid" | "failed" | "cancelled";
  checkoutUrl?: string;
};

const OFFER_LABELS: Record<string, string> = {
  badge_blue: "Badge Bleu · 30 jours",
  premium: "Premium · 30 jours",
  boost_3d: "Boost 3 jours",
  boost_7d: "Boost 7 jours",
  boost_14d: "Boost 14 jours",
};

const CANCEL_SIGNALS = new Set(["cancelled", "canceled", "cancel", "annule", "annulé"]);
const MAX_ATTEMPTS = 60;

export default function PaymentReturnPage() {
  const { currentUserAgency, refresh } = useActuHome();
  const [reference, setReference] = useState("");
  const [payment, setPayment] = useState<PaymentStatus | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(true);
  const [isMobileMoney, setIsMobileMoney] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelSignal = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const attempts = useRef(0);

  const cancelPayment = useCallback(
    async (ref: string) => {
      setCancelling(true);
      try {
        const response = await fetch("/api/payments", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reference: ref, action: "cancel" }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error || "Annulation impossible.");
        setPayment(result.payment as PaymentStatus);
        if (timer.current) clearTimeout(timer.current);
        setChecking(false);
        setConfirmCancel(false);
        if ((result.payment as PaymentStatus).status === "paid") await refresh();
      } catch (cancelError) {
        setError(cancelError instanceof Error ? cancelError.message : "Annulation impossible.");
      } finally {
        setCancelling(false);
      }
    },
    [refresh]
  );

  // Lecture de l'URL : référence, moyen de paiement et éventuel signal d'annulation.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const queryReference = params.get("reference") || "";
    setIsMobileMoney(params.get("method") === "mobile_money");
    const signals = [params.get("status"), params.get("payment_status"), params.get("result"), params.get("cancel")]
      .filter(Boolean)
      .map((value) => String(value).toLowerCase());
    cancelSignal.current =
      signals.some((value) => CANCEL_SIGNALS.has(value)) || params.get("cancel") === "1";
    setReference(queryReference);
    if (!queryReference) {
      setError("Référence de paiement manquante.");
      setChecking(false);
    }
  }, []);

  const check = useCallback(async () => {
    if (!reference) return;
    try {
      const response = await fetch(`/api/payments?reference=${encodeURIComponent(reference)}`, {
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de consulter le paiement.");
      const current = result.payment as PaymentStatus;
      setPayment(current);
      setError("");

      // Retour depuis la page carte avec annulation : on l'indique tout de suite.
      if (current.status === "pending" && cancelSignal.current) {
        cancelSignal.current = false;
        await cancelPayment(reference);
        return;
      }
      if (current.status === "paid") {
        setChecking(false);
        await refresh();
        return;
      }
      if (current.status === "failed" || current.status === "cancelled") {
        setChecking(false);
        return;
      }
      attempts.current += 1;
      if (attempts.current < MAX_ATTEMPTS) {
        // Vérification rapide au début, puis plus espacée pour ménager les connexions lentes.
        timer.current = setTimeout(() => void check(), attempts.current < 12 ? 3000 : 6000);
      } else {
        setChecking(false);
      }
    } catch (requestError) {
      setError(
        requestError instanceof Error ? requestError.message : "Erreur lors de la consultation du paiement."
      );
      // Connexion coupée : on réessaie un peu plus tard au lieu d'abandonner.
      timer.current = setTimeout(() => void check(), 8000);
    }
  }, [reference, refresh, cancelPayment]);

  useEffect(() => {
    if (!reference) return;
    void check();
    const onVisible = () => {
      // Retour sur l'application après validation sur le téléphone : vérification immédiate.
      if (document.visibilityState === "visible") {
        if (timer.current) clearTimeout(timer.current);
        void check();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [reference, check]);

  const status = payment?.status;
  const offerLabel = payment ? OFFER_LABELS[payment.offer] ?? payment.offer : "";

  const tone =
    status === "paid"
      ? { ring: "from-emerald-400 to-emerald-600", bg: "bg-emerald-50", icon: <CheckCircle2 className="h-10 w-10 text-emerald-600" /> }
      : status === "cancelled"
      ? { ring: "from-slate-300 to-slate-500", bg: "bg-slate-100", icon: <XCircle className="h-10 w-10 text-slate-600" /> }
      : status === "failed"
      ? { ring: "from-rose-400 to-rose-600", bg: "bg-rose-50", icon: <AlertCircle className="h-10 w-10 text-rose-600" /> }
      : { ring: "from-[#C5A059] to-[#1E3A5F]", bg: "bg-[#FBF6EC]", icon: isMobileMoney ? <Smartphone className="h-10 w-10 text-[#1E3A5F]" /> : <Loader2 className="h-10 w-10 animate-spin text-[#1E3A5F]" /> };

  return (
    <AppShell>
      <div className="px-4 py-8 sm:py-14">
        <section
          key={status ?? "loading"}
          className="mx-auto max-w-lg overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xl shadow-slate-200/60 animate-scale-in"
        >
          <div className="relative flex flex-col items-center px-6 pt-8 pb-6 text-center sm:px-8">
            <div className="relative">
              {status === "pending" || !status ? (
                <span className="absolute inset-0 rounded-full bg-[#C5A059]/30 animate-ping" />
              ) : null}
              <div className={`relative flex h-20 w-20 items-center justify-center rounded-full ${tone.bg}`}>
                <div className={`absolute inset-0 rounded-full bg-gradient-to-br ${tone.ring} opacity-15`} />
                {tone.icon}
              </div>
            </div>

            <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-[#0F172A]">
              {status === "paid"
                ? "Paiement confirmé"
                : status === "cancelled"
                ? "Paiement annulé"
                : status === "failed"
                ? "Paiement non abouti"
                : isMobileMoney
                ? "Validez sur votre téléphone"
                : "Confirmation du paiement"}
            </h1>

            {payment && (
              <div className="mt-3 inline-flex flex-wrap items-center justify-center gap-2 rounded-full bg-[#F8FAFC] px-4 py-1.5 text-sm">
                <span className="font-bold text-[#0F172A]">{offerLabel}</span>
                <span className="text-[#94A3B8]">·</span>
                <span className="font-semibold tabular-nums text-[#1E3A5F]">
                  {formatMoneyMinor(payment.amountCents, payment.currency)}
                </span>
              </div>
            )}

            {status === "cancelled" && (
              <p className="mt-4 text-sm leading-6 text-[#475569]">
                Vous avez annulé ce paiement. <strong>Aucun montant n’a été débité</strong> et aucune offre n’a été
                activée. Vous pouvez recommencer quand vous le souhaitez.
              </p>
            )}
            {status === "failed" && (
              <p className="mt-4 text-sm leading-6 text-[#475569]">
                Le paiement a été refusé ou a expiré. Aucune offre n’a été activée. Vérifiez votre solde ou votre
                numéro, puis réessayez.
              </p>
            )}
            {status === "pending" && isMobileMoney && (
              <ol className="mt-5 w-full space-y-2.5 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4 text-left text-sm text-[#0F172A] stagger">
                {[
                  "Une demande de paiement vient d’être envoyée sur votre téléphone.",
                  "Validez-la avec votre code PIN Mobile Money.",
                  "Restez sur cette page : l’offre s’active dès la confirmation.",
                ].map((text, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1E3A5F] text-xs font-bold text-white">
                      {i + 1}
                    </span>
                    <span className="leading-6">{text}</span>
                  </li>
                ))}
              </ol>
            )}
            {status === "pending" && !isMobileMoney && (
              <p className="mt-4 text-sm leading-6 text-[#475569]">
                Le prestataire n’a pas encore confirmé la transaction. Gardez cette page ouverte quelques instants.
              </p>
            )}

            {status === "paid" && ["badge_blue", "premium"].includes(payment?.offer ?? "") && (
              <p className="mt-4 w-full rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm font-semibold text-[#0F172A]">
                {currentUserAgency?.isVerified
                  ? "Votre Badge Bleu est actif sur votre profil et vos annonces."
                  : currentUserAgency?.verificationStatus === "rejected"
                  ? "Paiement confirmé, mais votre Badge Bleu a été retiré par l’équipe ActuHome. Contactez le support."
                  : "Paiement confirmé · votre Badge Bleu s’active dans quelques instants."}
              </p>
            )}
            {status === "paid" && (
              <p className="mt-3 text-xs text-[#64748B]">Un reçu vous a été envoyé par e-mail.</p>
            )}

            {error && (
              <p role="alert" className="mt-4 text-sm text-rose-600">
                {error}
              </p>
            )}

            {checking && status !== "cancelled" && (
              <p className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[#64748B]">
                <RefreshCw className="h-3.5 w-3.5 animate-spin" /> Vérification sécurisée en cours…
              </p>
            )}
          </div>

          <div className="border-t border-slate-100 bg-[#FCFCFD] px-6 py-5 sm:px-8">
            {status === "pending" && (
              <div className="mb-4">
                {!confirmCancel ? (
                  <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
                    {!checking && (
                      <button
                        type="button"
                        onClick={() => {
                          attempts.current = 0;
                          setChecking(true);
                          void check();
                        }}
                        className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-bold text-[#0F172A]"
                      >
                        <RefreshCw className="h-4 w-4" /> Vérifier à nouveau
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfirmCancel(true)}
                      className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white px-4 text-sm font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-4 w-4" /> Annuler le paiement
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-center animate-fade-in">
                    <p className="text-sm font-semibold text-rose-900">
                      Annuler cette commande ? Si vous avez déjà saisi votre code PIN, l’offre sera tout de même
                      activée à la confirmation.
                    </p>
                    <div className="mt-3 flex justify-center gap-2">
                      <button
                        type="button"
                        disabled={cancelling}
                        onClick={() => void cancelPayment(reference)}
                        className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-60"
                      >
                        {cancelling && <Loader2 className="h-4 w-4 animate-spin" />} Oui, annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancel(false)}
                        className="h-10 rounded-xl px-4 text-sm font-semibold text-[#475569] hover:bg-white"
                      >
                        Continuer à payer
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
              {(status === "cancelled" || status === "failed") && payment ? (
                <Link prefetch={false}
                  href={`/tarifs?offer=${encodeURIComponent(payment.offer)}`}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49]"
                >
                  Réessayer <ArrowRight className="h-4 w-4" />
                </Link>
              ) : (
                <Link prefetch={false}
                  href="/tarifs"
                  className="inline-flex h-11 items-center justify-center rounded-2xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49]"
                >
                  Retour aux offres
                </Link>
              )}
              <Link prefetch={false}
                href="/vendeur"
                className="inline-flex h-11 items-center justify-center rounded-2xl border border-slate-200 bg-white px-5 text-sm font-bold text-[#0F172A]"
              >
                Espace vendeur
              </Link>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
