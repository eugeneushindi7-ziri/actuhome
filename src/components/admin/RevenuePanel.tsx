"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { MONETIZATION_OFFERS, formatMoneyMinor } from "@/lib/monetization";

type RevenueSummary = {
  totals: {
    paid_cents?: number | string;
    month_cents?: number | string;
    paid_cdf_cents?: number | string;
    month_cdf_cents?: number | string;
    paid_count?: number;
    pending_count?: number;
    failed_count?: number;
    active_subscriptions?: number;
    active_promotions?: number;
  };
  byOffer: Array<{ offer_code: string; currency: string; count: number; cents: number | string }>;
  recent: Array<{
    reference: string;
    offer_code: string;
    amount_cents: number;
    currency: string;
    status: string;
    payment_method: string;
    created_at: string;
    paid_at: string | null;
    agency_name: string;
  }>;
};

const STATUS_STYLES: Record<string, string> = {
  paid: "bg-emerald-50 text-emerald-700",
  pending: "bg-amber-50 text-amber-700",
  failed: "bg-rose-50 text-rose-700",
};
const STATUS_LABELS: Record<string, string> = {
  paid: "Payé",
  pending: "En attente",
  failed: "Échoué",
  cancelled: "Annulé",
};

function money(cents: number | string | undefined, currency = "USD"): string {
  return formatMoneyMinor(Number(cents ?? 0), currency);
}

function bothCurrencies(usdCents: number | string | undefined, cdfCents: number | string | undefined): string {
  const cdf = Number(cdfCents ?? 0);
  return cdf > 0 ? `${money(usdCents)} + ${money(cdf, "CDF")}` : money(usdCents);
}

function offerName(code: string): string {
  if (code === "admin_boost") return "Boost offert";
  return code in MONETIZATION_OFFERS
    ? MONETIZATION_OFFERS[code as keyof typeof MONETIZATION_OFFERS].label
    : code;
}

export function RevenuePanel() {
  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/revenue", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Revenus indisponibles.");
      setSummary(result as RevenueSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revenus indisponibles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const totals = summary?.totals ?? {};
  const kpis = [
    { label: "Encaissé au total", value: bothCurrencies(totals.paid_cents, totals.paid_cdf_cents), hint: `${totals.paid_count ?? 0} paiements réussis` },
    { label: "Encaissé ce mois", value: bothCurrencies(totals.month_cents, totals.month_cdf_cents), hint: "Depuis le 1er du mois" },
    { label: "En attente", value: String(totals.pending_count ?? 0), hint: `${totals.failed_count ?? 0} échoués` },
    {
      label: "Offres actives",
      value: String((totals.active_subscriptions ?? 0) + (totals.active_promotions ?? 0)),
      hint: `${totals.active_promotions ?? 0} boosts · ${totals.active_subscriptions ?? 0} abonnements`,
    },
  ];

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-[#0F172A]">Revenus Getapay</h2>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-[#1E3A5F]"
        >
          {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          Actualiser
        </button>
      </div>

      {error && <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">{kpi.label}</p>
            <p className="mt-1 text-lg font-extrabold tabular-nums text-[#0F172A]">{kpi.value}</p>
            <p className="text-[11px] text-[#64748B]">{kpi.hint}</p>
          </div>
        ))}
      </div>

      {summary && summary.byOffer.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-bold text-[#0F172A]">Par offre</h3>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {summary.byOffer.map((row) => (
              <li key={`${row.offer_code}-${row.currency}`} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="font-semibold text-[#0F172A]">{offerName(row.offer_code)}</span>
                <span className="tabular-nums text-[#475569]">
                  {row.count} × · <strong className="text-[#0F172A]">{money(row.cents, row.currency)}</strong>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div>
        <h3 className="mb-2 text-sm font-bold text-[#0F172A]">Derniers paiements</h3>
        {summary && summary.recent.length === 0 ? (
          <p className="text-sm text-[#64748B]">Aucun paiement pour le moment.</p>
        ) : (
          <>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 sm:hidden">
            {(summary?.recent ?? []).map((payment) => (
              <li key={payment.reference} className="flex items-start justify-between gap-3 px-3 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[#0F172A]">{payment.agency_name}</p>
                  <p className="truncate text-[#475569]">
                    {offerName(payment.offer_code)} · {payment.payment_method === "admin_grant" ? "Offert par ActuHome" : payment.payment_method === "card" ? "Carte" : "Mobile Money"}
                  </p>
                  <p className="tabular-nums text-[#64748B]">
                    {new Date(payment.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-bold tabular-nums text-[#0F172A]">{money(payment.amount_cents, payment.currency)}</p>
                  <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[payment.status] ?? "bg-slate-100 text-slate-600"}`}>
                    {STATUS_LABELS[payment.status] ?? payment.status}
                  </span>
                </div>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-xl border border-slate-200 sm:block">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="bg-[#F8FAFC] text-[#64748B]">
                <tr>
                  <th className="px-3 py-2 font-bold">Date</th>
                  <th className="px-3 py-2 font-bold">Vendeur</th>
                  <th className="px-3 py-2 font-bold">Offre</th>
                  <th className="px-3 py-2 font-bold">Moyen</th>
                  <th className="px-3 py-2 text-right font-bold">Montant</th>
                  <th className="px-3 py-2 font-bold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(summary?.recent ?? []).map((payment) => (
                  <tr key={payment.reference}>
                    <td className="px-3 py-2 tabular-nums text-[#475569]">
                      {new Date(payment.created_at).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
                    </td>
                    <td className="px-3 py-2 font-semibold text-[#0F172A]">{payment.agency_name}</td>
                    <td className="px-3 py-2">{offerName(payment.offer_code)}</td>
                    <td className="px-3 py-2">{payment.payment_method === "admin_grant" ? "Offert par ActuHome" : payment.payment_method === "card" ? "Carte" : "Mobile Money"}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums">{money(payment.amount_cents, payment.currency)}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_STYLES[payment.status] ?? "bg-slate-100 text-slate-600"}`}>
                        {STATUS_LABELS[payment.status] ?? payment.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </div>
  );
}
