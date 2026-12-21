"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Ban,
  Building2,
  History,
  Mail,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
  UserPlus,
  Users,
  Zap,
} from "lucide-react";
import { AdminButton, AdminCard, adminFetch, formatDateTime } from "@/components/admin/admin-ui";

type Stats = {
  total: number;
  clients: number;
  sellers: number;
  agencies: number;
  individuals: number;
  new_7d: number;
  new_30d: number;
  active_30d: number;
  suspended: number;
  reachable: number;
  badges: number;
  premium: number;
  boosts: number;
  active_listings: number;
  listings: number;
  growth: Array<{ day: string; count: number }>;
};

type AuditEntry = {
  id: string;
  action: string;
  targetLabel: string;
  details: Record<string, unknown>;
  createdAt: string | null;
};

type Overview = {
  stats: Stats;
  actions: AuditEntry[];
  emailConfigured: boolean;
  marketingSentToday: number;
};

export const ACTION_LABELS: Record<string, string> = {
  suspend: "Compte suspendu",
  unsuspend: "Compte réactivé",
  delete: "Compte supprimé",
  grant_badge: "Badge Bleu offert",
  grant_premium: "Premium offert",
  revoke_badge: "Badge retiré",
  grant_boost: "Boost offert",
  revoke_boost: "Boost arrêté",
  message: "Message envoyé",
  marketing_optout: "Désabonné des campagnes",
  marketing_optin: "Réabonné aux campagnes",
  settings_update: "Réglages modifiés",
  campaign_create: "Campagne créée",
  campaign_launch: "Campagne envoyée",
  campaign_cancel: "Envoi arrêté",
};

function Kpi({
  icon,
  label,
  value,
  hint,
  accent = "text-[#0F172A]",
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  hint?: string;
  accent?: string;
}) {
  return (
    <div className="h-full min-w-0 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-[#64748B]">{label}</span>
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#1E3A5F]">{icon}</span>
      </div>
      <div className={`mt-2 text-2xl font-extrabold tabular-nums ${accent}`}>
        {typeof value === "number" ? value.toLocaleString("fr-FR") : value}
      </div>
      {hint && <div className="mt-0.5 truncate text-[11px] text-[#64748B]">{hint}</div>}
    </div>
  );
}

function GrowthChart({ growth }: { growth: Array<{ day: string; count: number }> }) {
  // 30 derniers jours, y compris les jours sans inscription.
  const days: Array<{ day: string; count: number }> = [];
  const byDay = new Map(growth.map((g) => [g.day, g.count]));
  for (let i = 29; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86_400_000);
    const key = date.toISOString().slice(0, 10);
    days.push({ day: key, count: byDay.get(key) ?? 0 });
  }
  const max = Math.max(1, ...days.map((d) => d.count));
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return (
    <div>
      <div className="flex h-36 items-end gap-[3px]" role="img" aria-label={`${total} inscriptions sur 30 jours`}>
        {days.map((d) => (
          <div key={d.day} className="group relative flex h-full min-w-0 flex-1 items-end">
            <div
              className="w-full rounded-t-[4px] bg-[#1E3A5F]/85 transition-colors group-hover:bg-[#C5A059]"
              style={{ height: `${Math.max(d.count ? 8 : 2, (d.count / max) * 100)}%`, opacity: d.count ? 1 : 0.25 }}
            />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-[#0F172A] px-1.5 py-0.5 text-[10px] font-bold text-white group-hover:block">
              {new Date(d.day).toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} · {d.count}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[10px] text-[#94A3B8]">
        <span>il y a 30 jours</span>
        <span>aujourd&apos;hui</span>
      </div>
    </div>
  );
}

export function AdminOverview({ onOpenUsers }: { onOpenUsers: (filter?: string) => void }) {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setData(await adminFetch<Overview>("/api/admin/overview"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Statistiques indisponibles.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (error) {
    return (
      <AdminCard>
        <p className="text-sm text-rose-700">{error}</p>
        <AdminButton tone="secondary" className="mt-3" onClick={() => void load()}>
          Réessayer
        </AdminButton>
      </AdminCard>
    );
  }
  if (!data) {
    return (
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
        ))}
      </div>
    );
  }

  const s = data.stats;
  return (
    <div className="space-y-5">
      {!data.emailConfigured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          L&apos;envoi d&apos;e-mails n&apos;est pas configuré sur le serveur : les notifications et campagnes ne partiront pas.
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <button type="button" onClick={() => onOpenUsers("all")} className="h-full text-left">
          <Kpi icon={<Users className="h-4 w-4" />} label="Utilisateurs" value={s.total} hint={`${s.active_30d} actifs sur 30 jours`} />
        </button>
        <Kpi
          icon={<UserPlus className="h-4 w-4" />}
          label="Nouveaux inscrits"
          value={s.new_7d}
          hint={`7 jours · ${s.new_30d} sur 30 jours`}
          accent="text-emerald-600"
        />
        <button type="button" onClick={() => onOpenUsers("client")} className="h-full text-left">
          <Kpi icon={<ShoppingBag className="h-4 w-4" />} label="Clients" value={s.clients} hint="Acheteurs et locataires" />
        </button>
        <button type="button" onClick={() => onOpenUsers("agency")} className="h-full text-left">
          <Kpi
            icon={<Building2 className="h-4 w-4" />}
            label="Vendeurs"
            value={s.sellers}
            hint={`${s.agencies} agences · ${s.individuals} particuliers`}
          />
        </button>
        <button type="button" onClick={() => onOpenUsers("badge")} className="h-full text-left">
          <Kpi
            icon={<BadgeCheck className="h-4 w-4" />}
            label="Badges Bleus actifs"
            value={s.badges}
            hint={`dont ${s.premium} Premium`}
            accent="text-[#1877F2]"
          />
        </button>
        <Kpi icon={<Zap className="h-4 w-4" />} label="Annonces boostées" value={s.boosts} hint="En ce moment" accent="text-[#C5A059]" />
        <Kpi
          icon={<Activity className="h-4 w-4" />}
          label="Annonces actives"
          value={s.active_listings}
          hint={`${s.listings} au total`}
        />
        <button type="button" onClick={() => onOpenUsers("suspended")} className="h-full text-left">
          <Kpi icon={<Ban className="h-4 w-4" />} label="Comptes suspendus" value={s.suspended} hint="Accès bloqué temporairement" accent="text-rose-600" />
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <AdminCard
          title={
            <span className="inline-flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-600" /> Inscriptions sur 30 jours
            </span>
          }
          description={`${s.new_30d} nouveaux comptes · ${s.reachable} joignables par e-mail marketing`}
          action={
            <AdminButton tone="ghost" className="h-8 px-2" onClick={() => void load()} loading={loading} aria-label="Actualiser">
              <RefreshCw className="h-4 w-4" />
            </AdminButton>
          }
        >
          <GrowthChart growth={s.growth} />
          <div className="mt-4 flex items-center gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
            <Mail className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
            <span>
              <strong className="text-[#0F172A]">{data.marketingSentToday}</strong> e-mail(s) marketing envoyé(s) aujourd&apos;hui
            </span>
          </div>
        </AdminCard>

        <AdminCard
          title={
            <span className="inline-flex items-center gap-2">
              <History className="h-4 w-4 text-[#1E3A5F]" /> Journal des actions
            </span>
          }
          description="Chaque action de l'administration est enregistrée."
        >
          {data.actions.length === 0 ? (
            <p className="text-sm text-[#64748B]">Aucune action pour le moment.</p>
          ) : (
            <ul className="max-h-80 divide-y divide-slate-100 overflow-y-auto pr-1">
              {data.actions.map((entry) => (
                <li key={entry.id} className="py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F172A]">{ACTION_LABELS[entry.action] ?? entry.action}</p>
                    {entry.details?.emailed === true && (
                      <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-emerald-700">
                        <Mail className="h-3 w-3" /> e-mail
                      </span>
                    )}
                  </div>
                  {entry.targetLabel && <p className="truncate text-xs text-[#475569]">{entry.targetLabel}</p>}
                  <p className="text-[11px] text-[#94A3B8]">{formatDateTime(entry.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>
      </div>
    </div>
  );
}
