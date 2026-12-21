"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Ban,
  Building2,
  Check,
  FileText,
  BarChart3,
  LayoutDashboard,
  Megaphone,
  Newspaper,
  Settings2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { RevenuePanel } from "@/components/admin/RevenuePanel";
import { AdminOverview } from "@/components/admin/AdminOverview";
import { AdminAudience } from "@/components/admin/AdminAudience";
import { AdminNews } from "@/components/admin/AdminNews";
import { AdminUsers } from "@/components/admin/AdminUsers";
import { AdminMarketing } from "@/components/admin/AdminMarketing";
import { AdminSettings } from "@/components/admin/AdminSettings";

type AdminTab =
  | "overview"
  | "audience"
  | "news"
  | "users"
  | "marketing"
  | "settings"
  | "revenue"
  | "verifications"
  | "reports"
  | "agencies"
  | "ads";

const ADMIN_TABS: AdminTab[] = ["overview", "audience", "news", "users", "marketing", "settings", "revenue", "verifications", "reports", "agencies", "ads"];
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { useActuHome } from "@/context/ActuHomeContext";
import {
  getConfirmedCampaignBudget,
  isCampaignPaymentConfirmed,
} from "@/lib/campaign-finances";
import { formatPrice, formatRelativeDate } from "@/lib/whatsapp";

export default function AdminBackOfficePage() {
  const {
    data,
    isLoading,
    currentUser,
    moderateVerification,
    moderateReport,
    toggleAgencyVerification,
    toggleAgencySuspension,
  } = useActuHome();

  const [tab, setTabState] = useState<AdminTab>("overview");
  const [usersFilter, setUsersFilter] = useState("all");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab") as AdminTab | null;
    if (requested && ADMIN_TABS.includes(requested)) setTabState(requested);
  }, []);

  const setTab = (next: AdminTab) => {
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url.toString());
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const [rejectionReasons, setRejectionReasons] = useState<Record<string, string>>({});

  const pendingVerifications = useMemo(
    () =>
      data?.verificationRequests.filter((v) => v.status === "pending_review") ?? [],
    [data?.verificationRequests]
  );

  const openReports = useMemo(
    () => data?.reports.filter((r) => r.status === "open") ?? [],
    [data?.reports]
  );

  const totalConfirmedCampaignBudget = useMemo(
    () => getConfirmedCampaignBudget(data?.adCampaigns ?? []),
    [data?.adCampaigns]
  );

  const activeCampaignsCount = useMemo(
    () =>
      data?.adCampaigns.filter(
        (campaign) =>
          campaign.status === "active" &&
          isCampaignPaymentConfirmed(campaign)
      ).length ?? 0,
    [data?.adCampaigns]
  );

  if (isLoading && !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-6xl px-3 pt-6 sm:px-6">
          <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </AppShell>
    );
  }

  if (currentUser?.role !== "admin") {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 pt-16">
          <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-[#1E3A5F]" />
            <h1 className="mt-3 text-xl font-extrabold text-[#0F172A]">Accès réservé</h1>
            <p className="mt-2 text-sm text-[#64748B]">
              Cette console est réservée à l&apos;équipe de modération ActuHome.
            </p>
            <Link prefetch={false} href="/" className="mt-5 inline-flex h-11 items-center rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white">
              Retour à l&apos;accueil
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-5 space-y-6">
        {/* En-tête Back-office */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1E3A5F] text-white flex items-center justify-center">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                Administration ActuHome
              </h1>
              <p className="text-xs text-[#64748B]">
                Utilisateurs, campagnes e-mail, personnalisation de l&apos;application et modération
              </p>
            </div>
          </div>

        </div>

        {/* Navigation Admin */}
        <nav aria-label="Sections de l'administration" className="no-scrollbar -mx-3 flex gap-2 overflow-x-auto px-3 sm:mx-0 sm:px-0">
          {(
            [
              { id: "overview", label: "Vue d'ensemble", icon: <LayoutDashboard className="h-4 w-4" /> },
              { id: "audience", label: "Audience", icon: <BarChart3 className="h-4 w-4" /> },
              { id: "news", label: "Actualités", icon: <Newspaper className="h-4 w-4" /> },
              { id: "users", label: "Utilisateurs", icon: <Users className="h-4 w-4" /> },
              { id: "marketing", label: "Campagnes e-mail", icon: <Megaphone className="h-4 w-4" /> },
              { id: "settings", label: "Personnalisation", icon: <Settings2 className="h-4 w-4" /> },
              { id: "revenue", label: "Revenus", icon: <Wallet className="h-4 w-4" /> },
              {
                id: "verifications",
                label: `Modération${pendingVerifications.length + openReports.length ? ` (${pendingVerifications.length + openReports.length})` : ""}`,
                icon: <ShieldCheck className="h-4 w-4" />,
              },
              { id: "agencies", label: "Vendeurs", icon: <Building2 className="h-4 w-4" /> },
            ] as Array<{ id: AdminTab; label: string; icon: React.ReactNode }>
          ).map((item) => {
            const active = tab === item.id || (item.id === "verifications" && (tab === "reports" || tab === "ads"));
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={active ? "page" : undefined}
                className={`inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-3.5 text-sm font-bold transition-colors ${
                  active ? "bg-[#1E3A5F] text-white shadow-sm" : "border border-slate-200 bg-white text-[#475569] hover:bg-slate-50"
                }`}
              >
                {item.icon}
                {item.label}
              </button>
            );
          })}
        </nav>

        {tab === "overview" && (
          <AdminOverview
            onOpenUsers={(filter) => {
              setUsersFilter(filter ?? "all");
              setTab("users");
            }}
          />
        )}
        {tab === "audience" && <AdminAudience />}
        {tab === "news" && <AdminNews />}
        {tab === "users" && <AdminUsers initialFilter={usersFilter} />}
        {tab === "marketing" && <AdminMarketing />}
        {tab === "settings" && <AdminSettings />}

        {/* KPIs Modération */}
        {(tab === "verifications" || tab === "reports" || tab === "ads") && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="text-xs font-semibold text-[#64748B]">
              Demandes Badge Bleu
            </div>
            <div className="text-2xl font-extrabold text-[#1877F2] mt-1 tabular-nums">
              {pendingVerifications.length}
            </div>
            <div className="text-[11px] text-[#64748B]">En attente de revue</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="text-xs font-semibold text-[#64748B]">
              Signalements ouverts
            </div>
            <div className="text-2xl font-extrabold text-rose-600 mt-1 tabular-nums">
              {openReports.length}
            </div>
            <div className="text-[11px] text-[#64748B]">À modérer</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="text-xs font-semibold text-[#64748B]">
              Campagnes actives
            </div>
            <div className="text-2xl font-extrabold text-[#F59E0B] mt-1 tabular-nums">
              {activeCampaignsCount}
            </div>
            <div className="text-[11px] text-[#64748B]">Sponsorisations en cours</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 p-4">
            <div className="text-xs font-semibold text-[#64748B]">
              Budget campagnes historiques
            </div>
            <div className="text-xl sm:text-2xl font-extrabold text-[#0F172A] mt-1 tabular-nums">
              {formatPrice(totalConfirmedCampaignBudget)}
            </div>
            <div className="text-[11px] text-[#25D366] font-semibold">
              Hors commandes Getapay
            </div>
          </div>
        </div>

        )}

        {/* Sous-onglets Modération */}
        {(tab === "verifications" || tab === "reports" || tab === "ads") && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTab("verifications")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "verifications"
                ? "bg-[#1E3A5F] text-white"
                : "bg-white border border-slate-200 text-[#64748B]"
            }`}
          >
            <VerifiedBadge size="sm" />
            Demandes Badge Bleu ({pendingVerifications.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("reports")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "reports"
                ? "bg-[#1E3A5F] text-white"
                : "bg-white border border-slate-200 text-[#64748B]"
            }`}
          >
            <AlertTriangle className="w-4 h-4 text-rose-500" />
            Signalements ({openReports.length})
          </button>

          <button
            type="button"
            onClick={() => setTab("ads")}
            className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
              tab === "ads"
                ? "bg-[#1E3A5F] text-white"
                : "bg-white border border-slate-200 text-[#64748B]"
            }`}
          >
            <TrendingUp className="w-4 h-4 text-[#F59E0B]" />
            Campagnes historiques ({data?.adCampaigns.length ?? 0})
          </button>


        </div>
        )}

        {tab === "revenue" && <RevenuePanel />}

        {/* FILE D'ATTENTE BADGE BLEU */}
        {tab === "verifications" && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              File d&apos;attente de certification Badge Bleu
            </h2>

            {isLoading ? (
              <div className="h-32 rounded-xl bg-slate-100 animate-pulse" />
            ) : pendingVerifications.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                Aucune demande de certification en attente.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingVerifications.map((req) => {
                  const agency = data?.agencies.find(
                    (a) => a.id === req.agencyId
                  );
                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-2xl border border-slate-200 bg-[#F8FAFC] flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {agency?.name || "Compte inconnu"}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-[#B45309] text-[10px] font-bold">
                            {req.subjectType === "agency"
                              ? "Agence"
                              : "Particulier"}
                          </span>
                          <span className="text-xs text-[#64748B]">
                            • {formatRelativeDate(req.createdAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs text-[#0F172A]">
                          {req.documents?.map((document) => (
                            <a
                              key={document.id}
                              href={`/api/verifications/document?id=${encodeURIComponent(document.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-blue-300"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#1877F2]" />
                              {document.documentType === "identity"
                                ? "Pièce d’identité"
                                : "Document officiel"} · {document.fileName}
                            </a>
                          ))}
                        </div>

                        {req.legalName && (
                          <div className="text-xs text-[#64748B]">
                            Raison sociale : <span className="font-semibold text-[#0F172A]">{req.legalName}</span>
                          </div>
                        )}
                        {req.registrationNumber && (
                          <div className="text-xs text-[#64748B]">
                            N° enregistrement :{" "}
                            <span className="font-semibold text-[#0F172A]">
                              {req.registrationNumber}
                            </span>
                          </div>
                        )}
                        {req.notes && (
                          <p className="text-xs text-[#64748B]">{req.notes}</p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex flex-col gap-1">
                          <label htmlFor={`reject-reason-${req.id}`} className="text-[10px] font-bold text-rose-700">
                            Motif obligatoire en cas de refus
                          </label>
                          <textarea
                            id={`reject-reason-${req.id}`}
                            value={rejectionReasons[req.id] ?? ""}
                            onChange={(event) =>
                              setRejectionReasons((current) => ({
                                ...current,
                                [req.id]: event.target.value,
                              }))
                            }
                            maxLength={500}
                            rows={2}
                            className="w-56 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                            placeholder="Indiquez les documents à corriger"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void moderateVerification(
                              req.id,
                              "rejected",
                              rejectionReasons[req.id]?.trim()
                            )
                          }
                          disabled={!rejectionReasons[req.id]?.trim()}
                          className="h-9 px-3.5 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-rose-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                          Refuser
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void moderateVerification(req.id, "approved")
                          }
                          className="h-9 px-4 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          Approuver le dossier
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* GESTION DES SIGNALEMENTS */}
        {tab === "reports" && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              Signalements & Modération des annonces
            </h2>

            {openReports.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                Aucun signalement en attente. La plateforme est saine.
              </p>
            ) : (
              <div className="space-y-3">
                {openReports.map((rep) => {
                  const prop = data?.properties.find(
                    (p) => p.id === rep.propertyId
                  );
                  const ag = data?.agencies.find((a) => a.id === rep.agencyId);
                  return (
                    <div
                      key={rep.id}
                      className="p-4 rounded-2xl border border-rose-200/70 bg-rose-50/40 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold uppercase">
                            {rep.reason}
                          </span>
                          <span className="text-xs text-[#64748B]">
                            Signalé par {rep.reporterName} •{" "}
                            {formatRelativeDate(rep.createdAt)}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#0F172A]">
                          {prop ? (
                            <Link prefetch={false}
                              href={`/biens/${prop.id}`}
                              className="hover:underline text-[#1E3A5F]"
                            >
                              {prop.title} (#{prop.refCode})
                            </Link>
                          ) : (
                            "Annonce supprimée"
                          )}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          Vendeur : {ag?.name}{" "}
                          {ag?.isVerified ? "(Badge Bleu actif)" : ""}
                        </div>
                        {rep.details && (
                          <p className="text-xs text-[#0F172A] mt-1">
                            « {rep.details} »
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void moderateReport(rep.id, "dismiss")}
                          className="h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#64748B] cursor-pointer"
                        >
                          Ignorer
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void moderateReport(rep.id, "suspend_property")
                          }
                          className="h-9 px-3 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                        >
                          Suspendre l&apos;annonce
                        </button>
                        {ag?.isVerified && (
                          <button
                            type="button"
                            onClick={() =>
                              void moderateReport(rep.id, "revoke_badge")
                            }
                            className="h-9 px-3 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
                          >
                            Retirer Badge Bleu
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void moderateReport(rep.id, "suspend_agency")
                          }
                          className="h-9 px-3 rounded-xl bg-rose-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Suspendre compte
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CAMPAGNES ET PAIEMENTS */}
        {tab === "ads" && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                Campagnes et budgets déclarés
              </h2>
              <span className="text-sm font-extrabold text-[#1E3A5F] tabular-nums">
                Paiements confirmés : {formatPrice(totalConfirmedCampaignBudget)}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-[#64748B]">
                    <th className="py-2.5 pr-3">Annonceur</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Paiement</th>
                    <th className="py-2.5 px-3">Budget</th>
                    <th className="py-2.5 px-3">Vues</th>
                    <th className="py-2.5 pl-3">WhatsApp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 tabular-nums">
                  {data?.adCampaigns.map((camp) => {
                    const ag = data.agencies.find((a) => a.id === camp.agencyId);
                    return (
                      <tr key={camp.id}>
                        <td className="py-3 pr-3 font-bold text-[#0F172A]">
                          {ag?.name || "Agence"}
                        </td>
                        <td className="py-3 px-3 capitalize">
                          {camp.targetType} ({camp.durationDays}j)
                        </td>
                        <td className="py-3 px-3 text-xs text-[#64748B]">
                          {camp.paymentOperator || camp.paymentMethod}
                          <span className="block">
                            {isCampaignPaymentConfirmed(camp)
                              ? "Paiement confirmé"
                              : "Paiement en attente"}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-bold">
                          {formatPrice(camp.budgetAmount)}
                        </td>
                        <td className="py-3 px-3">
                          {isCampaignPaymentConfirmed(camp)
                            ? camp.impressions.toLocaleString("fr-FR")
                            : "—"}
                        </td>
                        <td className="py-3 pl-3 font-bold text-[#25D366]">
                          {isCampaignPaymentConfirmed(camp)
                            ? camp.whatsappClicks
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* GESTION COMPTES & BADGES */}
        {tab === "agencies" && (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-[#0F172A]">
              Annuaire des comptes vendeurs & contrôle Badge Bleu
            </h2>

            <div className="space-y-3">
              {data?.agencies.map((ag) => (
                <div
                  key={ag.id}
                  className="p-3.5 rounded-2xl border border-slate-200 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={ag.logoUrl}
                      alt={ag.name}
                      className="w-11 h-11 rounded-full object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[#0F172A]">
                          {ag.name}
                        </span>
                        {ag.isVerified && <VerifiedBadge size="sm" />}
                        {ag.isSuspended && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                            Suspendu
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {ag.city} • +{ag.whatsappNumber}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void toggleAgencyVerification(ag.id, !ag.isVerified)
                      }
                      className={`h-8 px-3 rounded-xl text-xs font-bold cursor-pointer ${
                        ag.isVerified
                          ? "border border-slate-200 text-[#64748B]"
                          : "bg-[#1877F2] text-white"
                      }`}
                    >
                      {ag.isVerified ? "Retirer Badge Bleu" : "Accorder Badge Bleu"}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void toggleAgencySuspension(ag.id, !ag.isSuspended)
                      }
                      className={`h-8 px-3 rounded-xl text-xs font-bold cursor-pointer ${
                        ag.isSuspended
                          ? "bg-[#25D366] text-white"
                          : "border border-rose-200 text-rose-600"
                      }`}
                    >
                      {ag.isSuspended ? "Réactiver" : "Suspendre"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
