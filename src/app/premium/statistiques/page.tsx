"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, BarChart3, Eye, MousePointerClick } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { useActuHome } from "@/context/ActuHomeContext";

type DailyMetric = {
  date: string;
  views: number;
  whatsappClicks: number;
};

export default function PremiumAnalyticsPage() {
  const { currentUserAgency, data, refresh } = useActuHome();
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const [analytics, setAnalytics] = useState<DailyMetric[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [boostPropertyId, setBoostPropertyId] = useState("");
  const [boostMessage, setBoostMessage] = useState("");
  const [boostError, setBoostError] = useState("");
  const [movingBoost, setMovingBoost] = useState(false);
  const activeProperties =
    data?.properties.filter(
      (property) =>
        property.agencyId === currentUserAgency?.id &&
        property.status === "active"
    ) ?? [];
  const totals = useMemo(
    () =>
      analytics.reduce(
        (total, day) => ({
          views: total.views + day.views,
          clicks: total.clicks + day.whatsappClicks,
        }),
        { views: 0, clicks: 0 }
      ),
    [analytics]
  );
  const maxMetric = Math.max(
    1,
    ...analytics.flatMap((day) => [day.views, day.whatsappClicks])
  );

  const moveBoost = async (event: React.FormEvent) => {
    event.preventDefault();
    setBoostMessage("");
    setBoostError("");
    setMovingBoost(true);
    try {
      const response = await fetch("/api/premium/boost", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ propertyId: boostPropertyId }),
      });
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Impossible de déplacer le boost.");
      }
      setBoostMessage("Le boost Premium a été attribué à cette annonce.");
      await refresh();
    } catch (requestError) {
      setBoostError(
        requestError instanceof Error
          ? requestError.message
          : "Impossible de déplacer le boost."
      );
    } finally {
      setMovingBoost(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetch(`/api/premium/analytics?days=${days}`, { cache: "no-store" })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || "Impossible de charger les statistiques.");
        if (!cancelled) {
          setAnalytics(result.analytics as DailyMetric[]);
          setError("");
        }
      })
      .catch((requestError: unknown) => {
        if (!cancelled) {
          setError(
            requestError instanceof Error
              ? requestError.message
              : "Impossible de charger les statistiques."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  return (
    <AppShell>
      <main className="ah-warm-page min-h-[70vh] px-4 py-8 sm:px-6">
        <div className="mx-auto max-w-5xl">
          <Link prefetch={false} href="/vendeur" className="inline-flex items-center gap-2 text-sm font-semibold text-[#4A5568]">
            <ArrowLeft className="h-4 w-4" /> Espace vendeur
          </Link>
          <header className="mt-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#C5A059]">Tableau Premium</p>
              <h1 className="mt-1 font-serif text-3xl font-semibold text-[#0F1E3A]">Statistiques détaillées</h1>
              <p className="mt-2 text-sm text-[#64748B]">Vues des annonces et clics vers WhatsApp, jour après jour.</p>
            </div>
            <label className="text-sm font-semibold text-[#4A5568]">
              Période
              <select
                value={days}
                onChange={(event) => setDays(Number(event.target.value) as 7 | 30 | 90)}
                className="ml-2 h-10 rounded-xl border border-[#E6D8B5] bg-white px-3"
              >
                <option value={7}>7 jours</option>
                <option value={30}>30 jours</option>
                <option value={90}>90 jours</option>
              </select>
            </label>
          </header>

          {!error && (
            <section className="mt-6 rounded-2xl border border-[#E6D8B5] bg-white p-5 shadow-sm">
              <h2 className="font-serif text-xl font-semibold text-[#0F1E3A]">Boost Premium · 30 jours</h2>
              <p className="mt-1 text-sm text-[#64748B]">
                Vous pouvez déplacer le boost vers une autre annonce lorsque le bien boosté est vendu ou loué.
              </p>
              <form onSubmit={moveBoost} className="mt-4 flex flex-col gap-3 sm:flex-row">
                <select
                  required
                  value={boostPropertyId}
                  onChange={(event) => setBoostPropertyId(event.target.value)}
                  className="h-11 min-w-0 flex-1 rounded-xl border border-[#E6D8B5] bg-white px-3 text-sm"
                >
                  <option value="">Sélectionnez une annonce active</option>
                  {activeProperties.map((property) => (
                    <option key={property.id} value={property.id}>{property.title}</option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={!boostPropertyId || movingBoost}
                  className="h-11 rounded-xl bg-[#10254D] px-5 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {movingBoost ? "Mise à jour…" : "Attribuer / déplacer"}
                </button>
              </form>
              <p className="mt-2 text-xs text-[#64748B]">
                Le déplacement est refusé tant que l’annonce actuellement boostée est encore active.
              </p>
              {boostMessage && <p className="mt-2 text-sm font-semibold text-emerald-700">{boostMessage}</p>}
              {boostError && <p role="alert" className="mt-2 text-sm font-semibold text-rose-600">{boostError}</p>}
            </section>
          )}

          {error ? (
            <div role="alert" className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              {error}
              {error.includes("Premium") && (
                <Link prefetch={false} href="/tarifs" className="ml-2 font-semibold underline">Découvrir Premium</Link>
              )}
            </div>
          ) : (
            <>
              <section className="mt-7 grid gap-4 sm:grid-cols-2">
                <article className="rounded-2xl border border-[#E6D8B5] bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#64748B]"><Eye className="h-4 w-4 text-[#2563EB]" /> Vues</div>
                  <p className="mt-3 text-3xl font-semibold tabular-nums text-[#0F1E3A]">{loading ? "…" : totals.views.toLocaleString("fr-FR")}</p>
                </article>
                <article className="rounded-2xl border border-[#E6D8B5] bg-white p-5 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#64748B]"><MousePointerClick className="h-4 w-4 text-[#C5A059]" /> Clics WhatsApp / appel</div>
                  <p className="mt-3 text-3xl font-semibold tabular-nums text-[#0F1E3A]">{loading ? "…" : totals.clicks.toLocaleString("fr-FR")}</p>
                </article>
              </section>

              <section className="mt-5 rounded-2xl border border-[#E6D8B5] bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-5 flex items-center gap-2 text-sm font-bold text-[#0F1E3A]">
                  <BarChart3 className="h-4 w-4 text-[#C5A059]" /> Évolution quotidienne des vues
                </div>
                <div className="mb-3 flex gap-4 text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1"><span className="ah-chart-views h-2.5 w-2.5 rounded-sm" /> Vues</span>
                  <span className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-[#C5A059]" /> Clics WhatsApp</span>
                </div>
                {loading ? (
                  <div className="h-56 animate-pulse rounded-xl bg-slate-100" />
                ) : analytics.length === 0 ? (
                  <p className="py-16 text-center text-sm text-[#64748B]">Aucune activité enregistrée sur cette période.</p>
                ) : (
                  <div className="flex h-56 items-end gap-1 overflow-x-auto border-b border-slate-200 pb-2">
                    {analytics.map((day) => (
                      <div key={day.date} className="group flex min-w-8 flex-1 flex-col items-center justify-end gap-2">
                        <div className="flex h-[170px] items-end gap-0.5">
                          <div
                            title={`${day.date} · ${day.views} vues`}
                            className="ah-chart-views w-2.5 rounded-t-sm transition"
                            style={{ height: `${Math.max(3, (day.views / maxMetric) * 170)}px` }}
                          />
                          <div
                            title={`${day.date} · ${day.whatsappClicks} clics WhatsApp`}
                            className="w-2.5 rounded-t-sm bg-[#C5A059] transition hover:bg-[#9A762D]"
                            style={{ height: `${Math.max(3, (day.whatsappClicks / maxMetric) * 170)}px` }}
                          />
                        </div>
                        <span
                          title={`${day.date} · ${day.views} vues · ${day.whatsappClicks} clics WhatsApp`}
                          className="text-[9px] text-[#64748B]"
                        >
                          {new Date(`${day.date}T00:00:00`).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit" })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <p className="mt-3 text-xs text-[#64748B]">
                Les données reflètent les événements enregistrés par ActuHome; elles peuvent être différées de quelques minutes.
              </p>
            </>
          )}
        </div>
      </main>
    </AppShell>
  );
}
