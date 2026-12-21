"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  ExternalLink,
  Eye,
  Film,
  Home,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Store,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { BoostModal } from "@/components/ads/BoostModal";
import { OtpVerification } from "@/components/auth/OtpVerification";
import { AppShell } from "@/components/layout/AppShell";
import { ProfileMediaHeader } from "@/components/profile/ProfileMediaHeader";
import { EditPropertyModal } from "@/components/properties/EditPropertyModal";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { AnimatedNumber } from "@/components/ui/AnimatedNumber";
import { WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { useActuHome } from "@/context/ActuHomeContext";
import { MONETIZATION_OFFERS, formatMoneyMinor, formatOfferPrice, type MonetizationOffer } from "@/lib/monetization";
import { useSiteSettings } from "@/lib/use-site-settings";
import { DRC_CITIES } from "@/lib/rdc";
import { requestSellerPhoneCode, verifySellerPhoneCode, type PhoneCodeRequest } from "@/lib/seller-phone-client";
import { formatPrice, formatRelativeDate } from "@/lib/whatsapp";
import { firstPropertyImage } from "@/lib/media-placeholders";
import { Agency, Property, Story } from "@/types/actuhome";

type Tab = "listings" | "stories" | "visibility" | "badge" | "profile";

type MonetizationHistory = {
  payments: Array<{
    reference: string;
    offer: string;
    amountCents: number;
    currency: string;
    status: "pending" | "paid" | "failed" | "cancelled";
    paymentMethod: string;
    checkoutUrl?: string;
    createdAt?: string;
    paidAt?: string;
    propertyTitle?: string;
  }>;
  subscriptions: Array<{ plan: string; startsAt?: string; endsAt?: string }>;
  promotions: Array<{ propertyId: string; propertyTitle?: string; durationDays: number; endsAt?: string }>;
};

const dateFormatter = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
const formatDate = (iso?: string) => (iso ? dateFormatter.format(new Date(iso)) : "—");
/** Badge accordé sans limite (compte ActuHome). */
const isPermanent = (iso?: string | null) => Boolean(iso && new Date(iso).getUTCFullYear() >= 2099);

const cardClass = "rounded-2xl border border-slate-200/80 bg-white";
const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10";

export default function VendeurDashboardPage() {
  const { data, isLoading, currentUser, currentUserAgency, openAuthModal } = useActuHome();

  if (isLoading && !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-6xl space-y-4 px-3 pt-6 sm:px-6">
          <div className="h-36 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-2xl bg-slate-200/70" />
            ))}
          </div>
          <div className="h-80 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </AppShell>
    );
  }

  if (!currentUser) {
    return (
      <AppShell>
        <GateCard
          icon={<Lock className="h-6 w-6" />}
          title="Connectez-vous à votre espace vendeur"
          text="Gérez vos annonces, vos boosts et votre Badge Bleu."
          action={
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49]"
            >
              Se connecter <ArrowRight className="h-4 w-4" />
            </button>
          }
        />
      </AppShell>
    );
  }

  if (currentUser.role === "admin") {
    return (
      <AppShell>
        <GateCard
          icon={<BadgeCheck className="h-6 w-6" />}
          title="Compte administrateur"
          text="Les outils de modération et de suivi se trouvent dans la console d'administration."
          action={
            <Link prefetch={false} href="/admin" className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white">
              Ouvrir l&apos;administration <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      </AppShell>
    );
  }

  if (!currentUserAgency) {
    return (
      <AppShell>
        <GateCard
          icon={<Store className="h-6 w-6" />}
          title="Publiez vos biens gratuitement"
          text="Votre compte est un compte particulier. Activez un profil vendeur ou agence pour publier des annonces et accéder au tableau de bord."
          action={
            <Link prefetch={false}
              href="/profil#devenir-vendeur"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49]"
            >
              Devenir vendeur ou agence <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      </AppShell>
    );
  }

  return <SellerDashboard agency={currentUserAgency} />;
}

function GateCard({
  icon,
  title,
  text,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action: React.ReactNode;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 pt-16">
      <div className={`${cardClass} p-8 text-center shadow-[0_12px_35px_rgba(15,30,58,0.06)]`}>
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
          {icon}
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-[#64748B]">{text}</p>
        <div className="mt-6 flex justify-center">{action}</div>
      </div>
    </div>
  );
}

function SellerDashboard({ agency }: { agency: Agency }) {
  const { data, isLoading, updatePropertyStatus, deleteProperty, deleteStory } = useActuHome();
  const [editTarget, setEditTarget] = useState<Property | null>(null);
  const [editStory, setEditStory] = useState<Story | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ type: "property"; item: Property } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const isAgency = agency.accountType === "agency";
  const [tab, setTab] = useState<Tab>("listings");
  const [statusFilter, setStatusFilter] = useState<"all" | Property["status"]>("all");
  const [boostTarget, setBoostTarget] = useState<{ type: "property" | "story"; property?: Property; story?: Story } | null>(null);
  const [history, setHistory] = useState<MonetizationHistory | null>(null);
  const [historyError, setHistoryError] = useState("");

  const tabListRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Sur mobile, la barre d’onglets défile : on garde l’onglet actif visible sans faire bouger la page.
    const list = tabListRef.current;
    const item = list?.querySelector<HTMLElement>("[data-tab-active]");
    if (!list || !item) return;
    list.scrollTo({ left: Math.max(0, item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2), behavior: "smooth" });
  }, [tab]);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("tab");
    if (requested && ["listings", "visibility", "badge", "profile"].includes(requested)) {
      setTab(requested as Tab);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      setHistoryError("");
      const response = await fetch("/api/payments", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Historique indisponible.");
      setHistory(result as MonetizationHistory);
    } catch (error) {
      setHistoryError(error instanceof Error ? error.message : "Historique indisponible.");
    }
  }, []);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  // Les données arrivent déjà filtrées par le serveur : on ne garde que celles de ce compte.
  const properties = useMemo(
    () =>
      (data?.properties ?? [])
        .filter((p) => p.agencyId === agency.id)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [data?.properties, agency.id]
  );
  const stories = useMemo(
    () => (data?.stories ?? []).filter((s) => s.agencyId === agency.id),
    [data?.stories, agency.id]
  );

  const stats = useMemo(() => {
    const active = properties.filter((p) => p.status === "active");
    const views = properties.reduce((sum, p) => sum + p.viewsCount, 0);
    const contacts = properties.reduce((sum, p) => sum + p.whatsappClicksCount, 0);
    const storyViews = stories.reduce((sum, s) => sum + s.viewsCount, 0);
    return {
      active: active.length,
      total: properties.length,
      sponsored: active.filter((p) => p.isSponsored).length,
      views,
      contacts,
      storyViews,
      contactRate: views > 0 ? ((contacts / views) * 100).toFixed(1) : "0.0",
    };
  }, [properties, stories]);

  const hasPremium = Boolean(history?.subscriptions.some((s) => s.plan === "premium"));
  const pendingPayments = history?.payments.filter((p) => p.status === "pending").length ?? 0;

  const checklist = [
    { done: properties.length > 0, label: "Publier votre premier bien", href: "/publier" },
    { done: Boolean(agency.bio && agency.bio.length > 40), label: "Compléter votre présentation", tab: "profile" as Tab },
    { done: stories.length > 0, label: "Poster une Story 24h", href: "/publier?tab=story" },
    {
      done: agency.isVerified,
      label: "Obtenir le Badge Bleu",
      href: "/tarifs?offer=badge_blue",
    },
  ];
  const checklistDone = checklist.filter((item) => item.done).length;

  const filteredProperties =
    statusFilter === "all" ? properties : properties.filter((p) => p.status === statusFilter);

  const tabs: Array<{ id: Tab; label: string; count?: number; icon: React.ReactNode }> = [
    { id: "listings", label: "Annonces", count: properties.length, icon: <Home className="h-4 w-4" /> },
    { id: "stories", label: "Stories", count: stories.length, icon: <Film className="h-4 w-4" /> },
    {
      id: "visibility",
      label: "Visibilité & paiements",
      count: pendingPayments || undefined,
      icon: <Sparkles className="h-4 w-4 text-[#F59E0B]" />,
    },
    { id: "badge", label: "Badge Bleu", icon: <VerifiedBadge size="sm" /> },
    {
      id: "profile",
      label: isAgency ? "Page agence" : "Profil vendeur",
      icon: isAgency ? <Building2 className="h-4 w-4" /> : <UserRound className="h-4 w-4" />,
    },
  ];

  const changeStatus = async (property: Property, status: Property["status"]) => {
    await updatePropertyStatus(property.id, status);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    const ok =
      pendingDelete.type === "property"
        ? await deleteProperty(pendingDelete.item.id)
        : await deleteStory(pendingDelete.item.id);
    setDeleting(false);
    if (ok) setPendingDelete(null);
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 px-3 pb-6 pt-5 sm:px-6">
        {/* En-tête du compte */}
        <section className={`${cardClass} overflow-hidden shadow-sm animate-fade-up`}>
          <ProfileMediaHeader coverUrl={agency.coverUrl} avatarUrl={agency.logoUrl} name={agency.name}>
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-extrabold text-[#0F172A]">{agency.name}</h1>
                  {agency.isVerified && <VerifiedBadge size="md" />}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#1E3A5F]/10 px-2 py-0.5 font-bold text-[#1E3A5F]">
                    {isAgency ? <Building2 className="h-3 w-3" /> : <Store className="h-3 w-3" />}
                    {isAgency ? "Agence immobilière" : "Vendeur particulier"}
                  </span>
                  {hasPremium && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FBF4E7] px-2 py-0.5 font-bold text-[#9A762D]">
                      <Crown className="h-3 w-3" /> Premium
                    </span>
                  )}
                  <span className="text-[#64748B]">
                    {agency.neighborhood ? `${agency.neighborhood}, ` : ""}
                    {agency.city}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
              <Link prefetch={false}
                href={`/agences/${agency.slug}`}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#1E3A5F] hover:bg-slate-50"
              >
                <ExternalLink className="h-3.5 w-3.5" /> Page publique
              </Link>
              <Link prefetch={false}
                href="/tarifs"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#FFF7E8] px-3.5 text-xs font-bold text-[#B45309] hover:bg-[#FFEFD2]"
              >
                <Sparkles className="h-3.5 w-3.5" /> Tarifs & Badge Bleu
              </Link>
              <Link prefetch={false}
                href="/publier?tab=story"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#1E3A5F] hover:bg-slate-50"
              >
                <Film className="h-3.5 w-3.5" /> Story
              </Link>
              <Link prefetch={false}
                href="/publier"
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white hover:bg-[#162C49]"
              >
                <Plus className="h-4 w-4" /> Publier un bien
              </Link>
            </div>
            </div>
          </ProfileMediaHeader>
        </section>

        {agency.isSuspended && (
          <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <strong>Compte suspendu.</strong> Vos annonces ne sont plus visibles publiquement. Contactez
            support@actuhome.app pour en connaître la raison.
          </div>
        )}

        {/* Onglets */}
        <div ref={tabListRef} role="tablist" aria-label="Sections du tableau de bord" className="no-scrollbar relative flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              data-tab-active={tab === item.id ? "true" : undefined}
              onClick={() => setTab(item.id)}
              className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-bold transition sm:text-sm ${
                tab === item.id ? "bg-[#1E3A5F] text-white" : "text-[#64748B] hover:bg-slate-50 hover:text-[#0F172A]"
              }`}
            >
              {item.icon}
              {item.label}
              {item.count !== undefined && (
                <span
                  className={`rounded-full px-1.5 text-[10px] tabular-nums ${
                    tab === item.id ? "bg-white/20" : "bg-slate-100 text-[#475569]"
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Contenu de l’onglet : s’ouvre juste sous les onglets, avec une transition. */}
        <div key={tab} className="animate-fade-up space-y-5">
        {tab === "listings" && (
          <>
        {/* Checklist de démarrage */}
        {checklistDone < checklist.length && (
          <section className={`${cardClass} p-4 sm:p-5`} aria-labelledby="checklist-title">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 id="checklist-title" className="text-sm font-extrabold text-[#0F172A]">
                  Démarrez votre activité
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {checklistDone}/{checklist.length} étapes terminées
                </p>
              </div>
              <div className="h-2 w-28 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-[#16A34A] transition-all"
                  style={{ width: `${(checklistDone / checklist.length) * 100}%` }}
                />
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {checklist.map((item, index) => {
                const content = (
                  <>
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                        item.done ? "bg-[#16A34A] text-white" : "bg-white text-[#1E3A5F] ring-1 ring-slate-200"
                      }`}
                    >
                      {item.done ? "✓" : index + 1}
                    </span>
                    <span className={`text-xs font-bold ${item.done ? "text-[#64748B] line-through" : "text-[#0F172A]"}`}>
                      {item.label}
                    </span>
                  </>
                );
                const className = `flex min-h-12 items-center gap-3 rounded-xl border px-3 text-left ${
                  item.done ? "border-emerald-200 bg-emerald-50/50" : "border-slate-200 bg-[#F8FAFC] hover:border-[#1E3A5F]/40"
                }`;
                return item.href ? (
                  <Link prefetch={false} key={item.label} href={item.href} className={className}>
                    {content}
                  </Link>
                ) : (
                  <button key={item.label} type="button" onClick={() => item.tab && setTab(item.tab)} className={className}>
                    {content}
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Indicateurs */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <KpiCard
            label="Annonces actives"
            value={`${stats.active}`}
            hint={`${stats.total} au total · ${stats.sponsored} sponsorisée${stats.sponsored > 1 ? "s" : ""}`}
            icon={<Home className="h-4 w-4 text-[#1E3A5F]" />}
          />
          <KpiCard
            label="Vues des annonces"
            value={stats.views.toLocaleString("fr-FR")}
            hint={`${stats.storyViews.toLocaleString("fr-FR")} vues de Stories`}
            icon={<Eye className="h-4 w-4 text-[#1E3A5F]" />}
          />
          <KpiCard
            label="Contacts WhatsApp"
            value={stats.contacts.toLocaleString("fr-FR")}
            hint="Prospects redirigés vers vous"
            icon={<WhatsAppIcon className="h-4 w-4 text-[#25D366]" />}
            accent
          />
          <KpiCard
            label="Taux de contact"
            value={`${stats.contactRate} %`}
            hint="Contacts / vues"
            icon={<BarChart3 className="h-4 w-4 text-[#F59E0B]" />}
          />
        </div>

          </>
        )}

        {/* ANNONCES */}
        {tab === "listings" && (
          <section className={`${cardClass} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-bold text-[#0F172A]">Mes annonces</h2>
              <div className="no-scrollbar -mx-1 flex max-w-full items-center gap-1 overflow-x-auto rounded-xl bg-[#F1F5F9] p-1 text-xs">
                {(
                  [
                    ["all", "Toutes"],
                    ["active", "Actives"],
                    ["sold", "Vendues"],
                    ["rented", "Louées"],
                    ["suspended", "Suspendues"],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                    className={`h-8 shrink-0 whitespace-nowrap rounded-lg px-2.5 font-bold ${
                      statusFilter === value ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {isLoading ? (
              <div className="mt-4 h-32 animate-pulse rounded-xl bg-slate-100" />
            ) : filteredProperties.length === 0 ? (
              <EmptyState
                title={properties.length === 0 ? "Aucune annonce pour l'instant" : "Aucune annonce dans ce filtre"}
                text={
                  properties.length === 0
                    ? "La publication est gratuite. Ajoutez photos, prix et position pour apparaître sur la carte."
                    : "Choisissez un autre statut pour voir vos annonces."
                }
                action={
                  properties.length === 0 ? (
                    <Link prefetch={false} href="/publier" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white">
                      <Plus className="h-4 w-4" /> Publier un bien
                    </Link>
                  ) : null
                }
              />
            ) : (
              <ul className="mt-4 divide-y divide-slate-100">
                {filteredProperties.map((property) => (
                  <li key={property.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        loading="lazy"
                        decoding="async"
                        src={firstPropertyImage(property.images)}
                        alt=""
                        className="h-16 w-20 shrink-0 rounded-xl bg-slate-100 object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link prefetch={false}
                            href={`/biens/${property.id}`}
                            className="truncate text-sm font-bold text-[#0F172A] hover:text-[#1E3A5F]"
                          >
                            {property.title}
                          </Link>
                          <StatusPill status={property.status} />
                          {property.isSponsored && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                              <Sparkles className="h-3 w-3" />
                              Sponsorisé
                              {property.sponsorshipEndsAt && ` jusqu'au ${formatDate(property.sponsorshipEndsAt)}`}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-extrabold tabular-nums text-[#1E3A5F]">
                          {formatPrice(property.price, property.pricePeriod, property.currency)}
                        </p>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[#64748B]">
                          {property.refCode} · {property.viewsCount} vues · {property.whatsappClicksCount} contacts ·{" "}
                          {property.favoritesCount} favoris · {formatRelativeDate(property.createdAt)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {property.status === "suspended" ? (
                        <span className="text-xs font-semibold text-rose-700">Suspendue par la modération</span>
                      ) : (
                        <select
                          value={property.status}
                          onChange={(e) => void changeStatus(property, e.target.value as Property["status"])}
                          aria-label={`Statut de ${property.title}`}
                          className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-semibold"
                        >
                          <option value="active">Active</option>
                          <option value="sold">Vendue</option>
                          <option value="rented">Louée</option>
                        </select>
                      )}
                      {property.status !== "suspended" && (
                        <button
                          type="button"
                          onClick={() => setEditTarget(property)}
                          aria-label={`Modifier ${property.title}`}
                          title="Modifier"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E3A5F] hover:bg-slate-50"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setPendingDelete({ type: "property", item: property })}
                        aria-label={`Supprimer ${property.title}`}
                        title="Supprimer"
                        className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                      {property.status === "active" && (
                        <button
                          type="button"
                          onClick={() => setBoostTarget({ type: "property", property })}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3.5 text-xs font-extrabold text-white hover:bg-[#D97706]"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {property.isSponsored ? "Prolonger" : "Booster"}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* VISIBILITÉ & PAIEMENTS */}
        {tab === "visibility" && (
          <VisibilityTab
            history={history}
            error={historyError}
            onRetry={() => void loadHistory()}
            hasPremium={hasPremium}
          />
        )}

        {/* BADGE BLEU */}
        {tab === "badge" && <BadgeTab agency={agency} history={history} />}

        {/* PROFIL PUBLIC */}
        {tab === "profile" && <ProfileTab agency={agency} />}
        </div>
      </div>

      {editTarget && <EditPropertyModal property={editTarget} onClose={() => setEditTarget(null)} />}

      {pendingDelete && (
        <div className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h2 id="delete-title" className="text-base font-extrabold text-[#0F172A]">
              Supprimer cette annonce ?
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              {`« ${pendingDelete.item.title} » sera retirée définitivement, avec ses photos et ses statistiques.`}
            </p>
            {pendingDelete.type === "property" && pendingDelete.item.isSponsored && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Cette annonce a un boost en cours : il sera perdu et n&apos;est pas remboursé.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setPendingDelete(null)} className="h-10 rounded-xl px-4 text-sm font-semibold text-[#64748B] hover:bg-slate-50">
                Annuler
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void confirmDelete()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {boostTarget && (
        <BoostModal
          agencyId={agency.id}
          targetType={boostTarget.type}
          property={boostTarget.property}
          onClose={() => setBoostTarget(null)}
        />
      )}
    </AppShell>
  );
}

function KpiCard({
  label,
  value,
  hint,
  icon,
  accent = false,
}: {
  label: string;
  value: string;
  hint: string;
  icon: React.ReactNode;
  accent?: boolean;
}) {
  return (
    <div className={`${cardClass} lift p-4`}>
      <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
        <span>{label}</span>
        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#F8FAFC]">{icon}</span>
      </div>
      <div className={`mt-1 text-2xl font-extrabold tabular-nums ${accent ? "text-[#16A34A]" : "text-[#0F172A]"}`}>
        <AnimatedNumber value={value} />
      </div>
      <div className="mt-0.5 text-[11px] text-[#64748B]">{hint}</div>
    </div>
  );
}

function StatusPill({ status }: { status: Property["status"] }) {
  const styles: Record<Property["status"], string> = {
    active: "bg-emerald-50 text-emerald-700",
    sold: "bg-slate-100 text-slate-600",
    rented: "bg-slate-100 text-slate-600",
    suspended: "bg-rose-50 text-rose-700",
  };
  const labels: Record<Property["status"], string> = {
    active: "Active",
    sold: "Vendue",
    rented: "Louée",
    suspended: "Suspendue",
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${styles[status]}`}>{labels[status]}</span>;
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-8 text-center">
      <p className="text-sm font-bold text-[#0F172A]">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-xs leading-5 text-[#64748B]">{text}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

function offerLabel(code: string): string {
  if (code === "admin_boost") return "Boost offert";
  return code in MONETIZATION_OFFERS ? MONETIZATION_OFFERS[code as MonetizationOffer].label : code;
}

function VisibilityTab({
  history,
  error,
  onRetry,
  hasPremium,
}: {
  history: MonetizationHistory | null;
  error: string;
  onRetry: () => void;
  hasPremium: boolean;
}) {
  const pricing = useSiteSettings().pricing;
  if (error) {
    return (
      <section className={`${cardClass} p-5 text-sm`}>
        <p className="text-rose-700">{error}</p>
        <button type="button" onClick={onRetry} className="mt-2 font-bold text-[#1E3A5F] underline">
          Réessayer
        </button>
      </section>
    );
  }
  if (!history) {
    return <div className="h-64 animate-pulse rounded-2xl bg-slate-200/70" />;
  }

  const badge = history.subscriptions.find((s) => s.plan === "badge");
  const premium = history.subscriptions.find((s) => s.plan === "premium");

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <PlanCard
          title="Premium"
          icon={<Crown className="h-5 w-5" />}
          active={Boolean(premium)}
          detail={premium ? `Actif jusqu'au ${formatDate(premium.endsAt)}` : "Boost 30 jours + statistiques détaillées"}
          cta={premium ? { href: "/premium/statistiques", label: "Voir les statistiques" } : { href: "/tarifs?offer=premium", label: `Passer Premium · ${formatOfferPrice("premium", "USD", pricing)}` }}
        />
        <PlanCard
          title="Badge Bleu"
          icon={<BadgeCheck className="h-5 w-5" />}
          active={Boolean(badge || premium)}
          detail={
            badge
              ? isPermanent(badge.endsAt)
                ? "Badge permanent du compte ActuHome"
                : `Abonnement actif jusqu'au ${formatDate(badge.endsAt)}`
              : premium
              ? "Inclus dans votre Premium"
              : "Profil vérifié et bonus de confiance"
          }
          cta={badge || premium ? undefined : { href: "/tarifs?offer=badge_blue", label: `Activer · ${formatOfferPrice("badge_blue", "USD", pricing)} / mois` }}
        />
        <PlanCard
          title="Boosts actifs"
          icon={<Sparkles className="h-5 w-5" />}
          active={history.promotions.length > 0}
          detail={
            history.promotions.length > 0
              ? `${history.promotions.length} annonce${history.promotions.length > 1 ? "s" : ""} mise${history.promotions.length > 1 ? "s" : ""} en avant`
              : `Mettez une annonce en tête dès ${formatOfferPrice("boost_3d", "USD", pricing)}`
          }
          cta={{ href: "/tarifs?offer=boost_7d", label: "Booster une annonce" }}
        />
      </div>

      {history.promotions.length > 0 && (
        <section className={`${cardClass} p-4 sm:p-5`}>
          <h2 className="text-sm font-bold text-[#0F172A]">Annonces sponsorisées en cours</h2>
          <ul className="mt-3 divide-y divide-slate-100 text-sm">
            {history.promotions.map((promotion) => (
              <li key={`${promotion.propertyId}-${promotion.endsAt}`} className="flex items-center justify-between gap-3 py-2.5">
                <Link prefetch={false} href={`/biens/${promotion.propertyId}`} className="truncate font-semibold text-[#0F172A] hover:underline">
                  {promotion.propertyTitle || "Annonce"}
                </Link>
                <span className="shrink-0 text-xs text-[#64748B]">Jusqu&apos;au {formatDate(promotion.endsAt)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={`${cardClass} p-4 sm:p-5`}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-[#0F172A]">Historique des paiements</h2>
          <CreditCard className="h-4 w-4 text-[#64748B]" />
        </div>
        {history.payments.length === 0 ? (
          <p className="mt-3 text-sm text-[#64748B]">Aucun paiement pour le moment.</p>
        ) : (
          <>
          <ul className="mt-3 divide-y divide-slate-100 sm:hidden">
            {history.payments.map((payment) => (
              <li key={payment.reference} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">{offerLabel(payment.offer)}</p>
                  {payment.propertyTitle && <p className="truncate text-[11px] text-[#64748B]">{payment.propertyTitle}</p>}
                  <p className="mt-0.5 text-[11px] text-[#64748B]">
                    {formatDate(payment.createdAt)} · {payment.paymentMethod === "admin_grant" ? "Offert par ActuHome" : payment.paymentMethod === "card" ? "Carte" : "Mobile Money"}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums text-[#0F172A]">{payment.amountCents === 0 ? "Offert" : formatMoneyMinor(payment.amountCents, payment.currency)}</p>
                  <div className="mt-1">
                    <PaymentStatusBadge status={payment.status} reference={payment.reference} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="mt-3 hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-[#64748B]">
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="px-3 py-2 font-semibold">Offre</th>
                  <th className="px-3 py-2 font-semibold">Moyen</th>
                  <th className="px-3 py-2 font-semibold">Montant</th>
                  <th className="py-2 pl-3 font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {history.payments.map((payment) => (
                  <tr key={payment.reference}>
                    <td className="py-2.5 pr-3 text-[#64748B]">{formatDate(payment.createdAt)}</td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-[#0F172A]">{offerLabel(payment.offer)}</div>
                      {payment.propertyTitle && <div className="max-w-[220px] truncate text-[11px] text-[#64748B]">{payment.propertyTitle}</div>}
                    </td>
                    <td className="px-3 py-2.5 text-[#64748B]">{payment.paymentMethod === "admin_grant" ? "Offert par ActuHome" : payment.paymentMethod === "card" ? "Carte" : "Mobile Money"}</td>
                    <td className="px-3 py-2.5 font-bold text-[#0F172A]">{payment.amountCents === 0 ? "Offert" : formatMoneyMinor(payment.amountCents, payment.currency)}</td>
                    <td className="py-2.5 pl-3">
                      <PaymentStatusBadge status={payment.status} reference={payment.reference} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
      {hasPremium && (
        <Link prefetch={false} href="/premium/statistiques" className="inline-flex items-center gap-1 text-sm font-bold text-[#1E3A5F] hover:underline">
          Statistiques Premium détaillées <ArrowRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  );
}

function PaymentStatusBadge({ status, reference }: { status: string; reference: string }) {
  return (
    <>
      {status === "paid" ? (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> Payé
        </span>
      ) : status === "cancelled" ? (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-500">
          <XCircle className="h-3.5 w-3.5" /> Annulé
        </span>
      ) : status === "failed" ? (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
          <XCircle className="h-3.5 w-3.5" /> Échoué
        </span>
      ) : (
        <Link prefetch={false}
          href={`/paiement/retour?reference=${encodeURIComponent(reference)}`}
          className="inline-flex items-center gap-1 text-xs font-bold text-amber-700 underline"
        >
          <Clock className="h-3.5 w-3.5" /> En attente
        </Link>
      )}
    </>
  );
}

function PlanCard({
  title,
  icon,
  active,
  detail,
  cta,
}: {
  title: string;
  icon: React.ReactNode;
  active: boolean;
  detail: string;
  cta?: { href: string; label: string };
}) {
  return (
    <div className={`${cardClass} flex flex-col p-4 ${active ? "ring-1 ring-[#C5A059]/50" : ""}`}>
      <div className="flex items-center justify-between">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${active ? "bg-[#FBF4E7] text-[#C5A059]" : "bg-slate-100 text-[#64748B]"}`}>
          {icon}
        </span>
        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${active ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-[#64748B]"}`}>
          {active ? "Actif" : "Inactif"}
        </span>
      </div>
      <p className="mt-3 text-sm font-bold text-[#0F172A]">{title}</p>
      <p className="mt-0.5 text-xs leading-5 text-[#64748B]">{detail}</p>
      {cta && (
        <Link prefetch={false} href={cta.href} className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-[#1E3A5F] hover:underline">
          {cta.label} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      )}
    </div>
  );
}

function BadgeTab({ agency, history }: { agency: Agency; history: MonetizationHistory | null }) {
  const badgeSubscription = history?.subscriptions
    .filter((s) => s.plan === "badge" || s.plan === "premium")
    .sort((x, y) => (y.endsAt ?? "").localeCompare(x.endsAt ?? ""))[0];
  const revoked = agency.verificationStatus === "rejected";

  return (
    <section className={`${cardClass} space-y-4 p-4 sm:p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <VerifiedBadge size="lg" />
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Badge Bleu</h2>
            <p className="text-xs text-[#64748B]">
              Le badge rassure vos clients : il s&apos;affiche à côté de votre nom sur vos annonces, vos Stories et votre page publique.
            </p>
          </div>
        </div>
        {agency.isVerified && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#1877F2]/10 px-3 py-1 text-xs font-bold text-[#1877F2]">
            <CheckCircle2 className="h-4 w-4" /> Actif
          </span>
        )}
      </div>

      {revoked ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          Votre Badge Bleu a été retiré par l&apos;équipe ActuHome. Contactez support@actuhome.app pour en connaître la raison.
        </p>
      ) : agency.isVerified ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 p-4 text-sm text-[#0F172A]">
          <p>
            Votre badge est actif
            {isPermanent(badgeSubscription?.endsAt) ? (
              <> de façon <strong>permanente</strong></>
            ) : badgeSubscription?.endsAt ? (
              <> jusqu&apos;au <strong>{formatDate(badgeSubscription.endsAt)}</strong></>
            ) : null}
            .
          </p>
          <Link prefetch={false}
            href="/tarifs?offer=badge_blue"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 text-xs font-bold text-[#1877F2]"
          >
            Prolonger <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
          <p className="text-sm text-[#0F172A]">
            Le Badge Bleu s&apos;obtient depuis la grille tarifaire et s&apos;active dès la confirmation du paiement.
          </p>
          <Link prefetch={false}
            href="/tarifs?offer=badge_blue"
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1877F2] px-4 text-xs font-bold text-white hover:bg-[#1466D8]"
          >
            Obtenir le Badge Bleu <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      )}
    </section>
  );
}

function ProfileTab({ agency }: { agency: Agency }) {
  const { currentUser, data, updateAgencyProfile, showToast } = useActuHome();
  const isAgency = agency.accountType === "agency";
  const [name, setName] = useState(agency.name);
  const [city, setCity] = useState(agency.city);
  const [neighborhood, setNeighborhood] = useState(agency.neighborhood);
  const [whatsapp, setWhatsapp] = useState(agency.whatsappNumber);
  const [bio, setBio] = useState(agency.bio);
  const [saving, setSaving] = useState(false);
  const [phoneCode, setPhoneCode] = useState<PhoneCodeRequest | null>(null);

  useEffect(() => {
    setName(agency.name);
    setCity(agency.city);
    setNeighborhood(agency.neighborhood);
    setWhatsapp(agency.whatsappNumber);
    setBio(agency.bio);
  }, [agency]);

  const payload = { name: name.trim(), city, neighborhood: neighborhood.trim(), whatsappNumber: whatsapp, bio: bio.trim() };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const cleanPhone = whatsapp.replace(/\D/g, "");
      const needsOtp =
        Boolean(data?.whatsappOtpRequired) &&
        cleanPhone !== agency.whatsappNumber &&
        !(currentUser?.whatsappVerified && currentUser.phoneWhatsapp === cleanPhone);
      if (needsOtp) {
        setPhoneCode(await requestSellerPhoneCode(whatsapp));
        return;
      }
      await updateAgencyProfile(payload);
      showToast("Profil public mis à jour.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Mise à jour impossible.", "error");
    } finally {
      setSaving(false);
    }
  };

  if (phoneCode) {
    return (
      <section className={`${cardClass} mx-auto max-w-md p-6`}>
        <OtpVerification
          destination={phoneCode.destination}
          channel="whatsapp"
          developmentCode={phoneCode.developmentCode}
          onVerify={async (code) => {
            await verifySellerPhoneCode(whatsapp, code);
            await updateAgencyProfile(payload);
            setPhoneCode(null);
            showToast("Numéro vérifié et profil mis à jour.", "success");
          }}
          onResend={async () => {
            const result = await requestSellerPhoneCode(whatsapp);
            setPhoneCode(result);
            return result.developmentCode;
          }}
        />
        <button type="button" onClick={() => setPhoneCode(null)} className="mt-4 text-xs font-semibold text-[#64748B] underline">
          Annuler
        </button>
      </section>
    );
  }

  return (
    <section className={`${cardClass} p-5 sm:p-6`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#0F172A]">{isAgency ? "Page publique de l'agence" : "Profil vendeur public"}</h2>
          <p className="text-xs text-[#64748B]">Ces informations apparaissent sur vos annonces et votre page publique.</p>
        </div>
        <Link prefetch={false} href={`/agences/${agency.slug}`} className="inline-flex items-center gap-1 text-xs font-bold text-[#1E3A5F] hover:underline">
          Aperçu <ExternalLink className="h-3.5 w-3.5" />
        </Link>
      </div>
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-bold text-[#64748B]">{isAgency ? "Nom de l'agence" : "Nom affiché"}</span>
          <input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={100} className={inputClass} />
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-bold text-[#64748B]">Ville</span>
          <select value={city} onChange={(e) => setCity(e.target.value)} className={inputClass}>
            {!DRC_CITIES.some((c) => c.name === city) && <option value={city}>{city}</option>}
            {DRC_CITIES.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-bold text-[#64748B]">Commune / quartier</span>
          <input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} required maxLength={120} className={inputClass} />
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-bold text-[#64748B]">Numéro WhatsApp de contact</span>
          <input
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            inputMode="tel"
            placeholder="243812345678"
            className={inputClass}
          />
          {data?.whatsappOtpRequired && (
            <span className="block text-[11px] text-[#64748B]">Un nouveau numéro doit être confirmé par un code WhatsApp.</span>
          )}
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-bold text-[#64748B]">Présentation</span>
          <textarea
            rows={4}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            maxLength={800}
            placeholder={
              isAgency
                ? "Votre agence, vos zones d'intervention, vos spécialités, vos horaires…"
                : "Présentez-vous et vos biens en quelques lignes."
            }
            className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10"
          />
          <span className="block text-right text-[11px] tabular-nums text-[#94A3B8]">{bio.length}/800</span>
        </label>
        <div className="flex justify-end sm:col-span-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49] disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Enregistrer
          </button>
        </div>
      </form>
    </section>
  );
}
