"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bot, Globe2, MessageCircle, MousePointerClick, RefreshCw, Search, ShieldCheck } from "lucide-react";
import { AdminButton, AdminCard, adminFetch } from "@/components/admin/admin-ui";
import type { AudienceSummary } from "@/lib/audience-repo";

const PERIODS = [7, 30, 90] as const;

function evolution(current: number, previous: number): string {
  if (previous === 0) return current > 0 ? "nouveau" : "—";
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct >= 0 ? "+" : ""}${pct} % vs période précédente`;
}

function DailyChart({ daily, days }: { daily: AudienceSummary["daily"]; days: number }) {
  const byDay = new Map(daily.map((d) => [d.day, d.entries]));
  const points: Array<{ day: string; count: number }> = [];
  for (let i = days - 1; i >= 0; i--) {
    // Jours calculés à l'heure de Kinshasa, comme côté serveur.
    const key = new Date(Date.now() - i * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Africa/Kinshasa" });
    points.push({ day: key, count: byDay.get(key) ?? 0 });
  }
  const max = Math.max(1, ...points.map((p) => p.count));
  const total = points.reduce((s, p) => s + p.count, 0);
  return (
    <div>
      <div className="flex h-36 items-end gap-[2px]" role="img" aria-label={`${total} visites sur ${days} jours`}>
        {points.map((p) => (
          <div key={p.day} className="group relative flex h-full min-w-0 flex-1 items-end">
            <div
              className="w-full rounded-t-[3px] bg-[#1E3A5F]/85 transition-colors group-hover:bg-[#C5A059]"
              style={{ height: `${Math.max(p.count ? 8 : 2, (p.count / max) * 100)}%`, opacity: p.count ? 1 : 0.25 }}
            />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-bold text-white group-hover:block">
              {new Date(p.day).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {p.count}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-[#94A3B8]">
        <span>il y a {days} jours</span>
        <span>aujourd&apos;hui</span>
      </div>
    </div>
  );
}

function ShareList({ rows }: { rows: Array<{ key: string; label: string; value: number; hint?: string }> }) {
  const total = rows.reduce((s, r) => s + r.value, 0);
  if (total === 0) return <p className="text-sm text-[#64748B]">Pas encore de données sur cette période.</p>;
  return (
    <ul className="space-y-2.5">
      {rows.map((r) => {
        const share = r.value / total;
        return (
          <li key={r.key}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-semibold text-[#0F172A]">{r.label}</span>
              <span className="shrink-0 tabular-nums text-[#475569]">
                <strong className="text-[#0F172A]">{r.value}</strong> · {Math.round(share * 100)} %
              </span>
            </div>
            {r.hint && <p className="text-[11px] text-[#94A3B8]">{r.hint}</p>}
            <div className="mt-1 h-1.5 rounded-full bg-slate-100">
              <div className="h-1.5 rounded-full bg-[#1E3A5F]" style={{ width: `${Math.max(2, share * 100)}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function AdminAudience() {
  const [days, setDays] = useState<number>(30);
  const [data, setData] = useState<AudienceSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await adminFetch<AudienceSummary>(`/api/admin/audience?days=${days}`));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Statistiques indisponibles.");
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load]);

  const t = data?.totals;
  const kpis = data && t
    ? [
        { icon: <Globe2 className="h-4 w-4" />, label: "Visites", value: t.entries, hint: evolution(t.entries, data.previous.entries) },
        { icon: <Search className="h-4 w-4" />, label: "Depuis les moteurs", value: t.searchEntries, hint: evolution(t.searchEntries, data.previous.searchEntries) },
        { icon: <Bot className="h-4 w-4" />, label: "Depuis les assistants IA", value: t.aiEntries, hint: evolution(t.aiEntries, data.previous.aiEntries) },
        { icon: <MousePointerClick className="h-4 w-4" />, label: "Pages vues", value: t.pageViews, hint: `${Math.round(t.mobileShare * 100)} % sur mobile` },
        { icon: <MessageCircle className="h-4 w-4" />, label: "Contacts WhatsApp", value: data.events.whatsappClicks, hint: `${data.events.propertyViews} vues d'annonces` },
      ]
    : [];

  return (
    <div className="space-y-4">
      <AdminCard
        title="Audience du site"
        description="Mesure interne sans cookie : seuls des totaux par jour sont conservés (aucune adresse IP, aucun identifiant)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-xl border border-slate-200 p-0.5" role="group" aria-label="Période">
              {PERIODS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setDays(p)}
                  aria-pressed={days === p}
                  className={`h-8 rounded-lg px-3 text-xs font-bold ${days === p ? "bg-[#1E3A5F] text-white" : "text-[#475569] hover:bg-slate-50"}`}
                >
                  {p} j
                </button>
              ))}
            </div>
            <AdminButton tone="secondary" onClick={() => void load()} loading={loading}>
              <RefreshCw className="h-3.5 w-3.5" /> Actualiser
            </AdminButton>
          </div>
        }
      >
        {error && <p className="mb-3 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                {k.icon}
                {k.label}
              </p>
              <p className="mt-1 text-lg font-extrabold tabular-nums text-[#0F172A]">{k.value}</p>
              <p className="text-[11px] text-[#64748B]">{k.hint}</p>
            </div>
          ))}
        </div>
        {data && (
          <div className="mt-5">
            <h3 className="mb-2 text-sm font-bold text-[#0F172A]">Visites par jour</h3>
            <DailyChart daily={data.daily} days={data.days} />
          </div>
        )}
      </AdminCard>

      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          <AdminCard title="Provenance" description="D'où arrivent les visiteurs (première page de la visite).">
            <ShareList rows={data.byKind.map((r) => ({ key: r.kind, label: r.label, value: r.entries }))} />
          </AdminCard>
          <AdminCard title="Sources détaillées" description="Google, Bing, ChatGPT, Facebook, liens suivis (utm_source)…">
            <ShareList rows={data.bySource.map((r) => ({ key: `${r.kind}-${r.source}`, label: r.source, value: r.entries }))} />
          </AdminCard>
          <AdminCard title="Pages consultées" description="Pages vues par type de page publique.">
            <ShareList
              rows={data.byPage.map((r) => ({
                key: r.page,
                label: r.page,
                value: r.pageViews,
                hint: r.entries ? `${r.entries} visite(s) commencée(s) ici` : undefined,
              }))}
            />
          </AdminCard>
        </div>
      )}

      <p className="flex items-start gap-2 px-1 text-xs leading-5 text-[#64748B]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
        Les robots, les espaces privés (compte, admin, publication) et les navigateurs qui demandent à ne pas être suivis ne sont pas comptés.
        Pour les requêtes tapées dans Google et votre position, utilisez Google Search Console.
      </p>
    </div>
  );
}
