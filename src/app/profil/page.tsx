"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Heart,
  KeyRound,
  LayoutDashboard,
  Laptop,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  Palette,
  ShieldCheck,
  Store,
  Trash2,
  UserRound,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { OtpVerification } from "@/components/auth/OtpVerification";
import { PropertyCard } from "@/components/properties/PropertyCard";
import { ProfileMediaHeader } from "@/components/profile/ProfileMediaHeader";
import { PreferencesPanel } from "@/components/profile/PreferencesPanel";
import { RecentlyViewed } from "@/components/properties/RecentlyViewed";
import { PhoneNumberField } from "@/components/auth/PhoneNumberField";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { useActuHome } from "@/context/ActuHomeContext";
import { DEFAULT_CITY, DRC_CITIES } from "@/lib/rdc";
import { requestSellerPhoneCode, verifySellerPhoneCode, type PhoneCodeRequest } from "@/lib/seller-phone-client";
import { formatRelativeDate } from "@/lib/whatsapp";
import { UserRole, UserSessionInfo } from "@/types/actuhome";

type Section = "favorites" | "account" | "appearance" | "security" | "become-seller";

const ROLE_LABELS: Record<UserRole, string> = {
  client: "Particulier",
  seller: "Vendeur particulier",
  agency: "Agence immobilière",
  admin: "Administrateur",
};

const cardClass = "rounded-2xl border border-slate-200/80 bg-white";
const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10";

export default function ProfilPage() {
  const { data, isLoading, currentUser, currentUserAgency, openAuthModal, logout } = useActuHome();
  const [section, setSection] = useState<Section>("favorites");

  useEffect(() => {
    if (window.location.hash === "#devenir-vendeur") setSection("become-seller");
    if (window.location.hash === "#apparence") setSection("appearance");
  }, []);

  const favoriteProperties = useMemo(() => {
    if (!data) return [];
    return data.properties.filter((p) => data.favorites.includes(p.id) && p.status === "active");
  }, [data]);

  if (isLoading && !data) {
    return (
      <AppShell>
        <div className="mx-auto max-w-5xl space-y-4 px-3 pt-6 sm:px-6">
          <div className="h-32 animate-pulse rounded-2xl bg-slate-200/70" />
          <div className="h-96 animate-pulse rounded-2xl bg-slate-200/70" />
        </div>
      </AppShell>
    );
  }

  if (!currentUser) {
    return (
      <AppShell>
        <div className="mx-auto max-w-lg px-4 pt-16">
          <div className={`${cardClass} p-8 text-center`}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
              <UserRound className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-extrabold text-[#0F172A]">Votre espace ActuHome</h1>
            <p className="mt-2 text-sm leading-6 text-[#64748B]">
              Connectez-vous pour retrouver vos favoris, gérer votre compte ou publier des biens.
            </p>
            <button
              type="button"
              onClick={() => openAuthModal("login")}
              className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white"
            >
              <LogIn className="h-4 w-4" /> Se connecter
            </button>
          </div>
        </div>
      </AppShell>
    );
  }

  const isPro = currentUser.role === "seller" || currentUser.role === "agency";
  const isClient = currentUser.role === "client";
  const navItems: Array<{ id: Section; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: "favorites", label: "Favoris", icon: <Heart className="h-4 w-4" />, badge: favoriteProperties.length },
    { id: "account", label: "Mon compte", icon: <UserRound className="h-4 w-4" /> },
    { id: "appearance", label: "Apparence", icon: <Palette className="h-4 w-4" /> },
    { id: "security", label: "Sécurité", icon: <ShieldCheck className="h-4 w-4" /> },
    ...(isClient
      ? [{ id: "become-seller" as Section, label: "Publier des biens", icon: <Store className="h-4 w-4" /> }]
      : []),
  ];

  return (
    <AppShell>
      <div className="mx-auto max-w-5xl space-y-5 px-3 pb-6 pt-5 sm:px-6">
        {/* Carte d'identité : couverture + photo modifiables */}
        <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-sm animate-fade-up">
          <ProfileMediaHeader
            coverUrl={currentUserAgency?.coverUrl || currentUser.coverUrl}
            avatarUrl={currentUser.avatarUrl}
            name={currentUser.fullName}
          >
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl sm:text-2xl font-extrabold text-[#0F172A]">{currentUser.fullName}</h1>
                  {currentUserAgency?.isVerified && <VerifiedBadge size="md" />}
                </div>
                <p className="mt-0.5 truncate text-sm text-[#64748B]">{currentUser.email}</p>
                <span className="mt-2 inline-flex rounded-full bg-[#1E3A5F]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#1E3A5F]">
                  {ROLE_LABELS[currentUser.role]}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {isPro && (
                  <Link prefetch={false}
                    href="/vendeur"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white hover:bg-[#162C49]"
                  >
                    <LayoutDashboard className="h-4 w-4" /> Tableau de bord
                  </Link>
                )}
                {isPro && !currentUserAgency?.isVerified && (
                  <Link prefetch={false}
                    href="/tarifs?offer=badge_blue"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1877F2] px-4 text-xs font-bold text-white hover:bg-[#1466D8]"
                  >
                    <BadgeCheck className="h-4 w-4" /> Obtenir le Badge Bleu
                  </Link>
                )}
                {currentUser.role === "admin" && (
                  <Link prefetch={false}
                    href="/admin"
                    className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white"
                  >
                    <ShieldCheck className="h-4 w-4" /> Administration
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-4 text-xs font-bold text-[#64748B] hover:bg-slate-50"
                >
                  <LogOut className="h-4 w-4" /> Déconnexion
                </button>
              </div>
            </div>

            {isPro && currentUserAgency && (
              <Link prefetch={false}
                href="/vendeur"
                className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3 hover:border-[#1E3A5F]/40"
              >
                <span className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img loading="lazy" decoding="async" src={currentUserAgency.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-xl object-cover" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#0F172A]">{currentUserAgency.name}</span>
                    <span className="block text-xs text-[#64748B]">
                      {currentUserAgency.accountType === "agency" ? "Agence" : "Vendeur"} ·{" "}
                      {(data?.properties ?? []).filter((p) => p.agencyId === currentUserAgency.id && p.status === "active").length}{" "}
                      annonce(s) active(s)
                    </span>
                  </span>
                </span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#1E3A5F]" />
              </Link>
            )}
          </ProfileMediaHeader>
        </section>

        <div className="grid gap-5 md:grid-cols-[220px_1fr]">
          <nav aria-label="Sections du profil" className="no-scrollbar flex gap-1 overflow-x-auto md:flex-col">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                aria-current={section === item.id ? "page" : undefined}
                className={`inline-flex h-11 shrink-0 items-center gap-2.5 rounded-xl px-3.5 text-sm font-bold transition ${
                  section === item.id
                    ? "bg-[#1E3A5F] text-white"
                    : "text-[#475569] hover:bg-white hover:text-[#0F172A]"
                }`}
              >
                {item.icon}
                {item.label}
                {item.badge ? (
                  <span
                    className={`ml-auto rounded-full px-1.5 text-[10px] tabular-nums ${
                      section === item.id ? "bg-white/20" : "bg-slate-200/80"
                    }`}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            ))}
          </nav>

          <div key={section} className="min-w-0 animate-fade-up">
            {section === "favorites" && (
              <section className={`${cardClass} p-4 sm:p-5`}>
                <h2 className="text-base font-bold text-[#0F172A]">Mes favoris</h2>
                {favoriteProperties.length === 0 ? (
                  <div className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-[#F8FAFC] p-8 text-center">
                    <Heart className="mx-auto h-8 w-8 text-[#CBD5E1]" />
                    <p className="mt-2 text-sm font-bold text-[#0F172A]">Aucun favori pour l&apos;instant</p>
                    <p className="mt-1 text-xs text-[#64748B]">
                      Touchez le cœur d&apos;une annonce pour la retrouver ici, sur tous vos appareils.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Link prefetch={false} href="/" className="inline-flex h-10 whitespace-nowrap items-center rounded-xl bg-[#1E3A5F] px-4 text-xs font-bold text-white">
                        Parcourir les annonces
                      </Link>
                      <Link prefetch={false} href="/carte" className="inline-flex h-10 whitespace-nowrap items-center rounded-xl border border-slate-200 px-4 text-xs font-bold text-[#1E3A5F]">
                        Voir la carte
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {favoriteProperties.map((property) => (
                      <PropertyCard key={property.id} property={property} />
                    ))}
                  </div>
                )}
              </section>
            )}
            {section === "favorites" && (
              <div className="mt-5">
                <RecentlyViewed title="Consultés récemment" limit={12} />
              </div>
            )}
            {section === "account" && <AccountSection />}
            {section === "appearance" && <PreferencesPanel />}
            {section === "security" && <SecuritySection />}
            {section === "become-seller" && isClient && <BecomeSellerSection />}
          </div>
        </div>
      </div>
    </AppShell>
  );
}

function AccountSection() {
  const { currentUser, updateAccountProfile, showToast } = useActuHome();
  const [fullName, setFullName] = useState(currentUser?.fullName ?? "");
  const [city, setCity] = useState(currentUser?.city ?? DEFAULT_CITY);
  const [phone, setPhone] = useState(currentUser?.phoneWhatsapp ?? "");
  const [saving, setSaving] = useState(false);

  if (!currentUser) return null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await updateAccountProfile({ fullName: fullName.trim(), city, phoneWhatsapp: phone });
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Erreur lors de la sauvegarde.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="text-base font-bold text-[#0F172A]">Informations personnelles</h2>
      <p className="text-xs text-[#64748B]">
        {currentUser.role === "client"
          ? "Ces informations restent privées."
          : "Le nom, la ville et la description de vos annonces se modifient depuis le tableau de bord (onglet Profil)."}
      </p>
      <form onSubmit={save} className="mt-5 grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-xs font-bold text-[#64748B]">Nom complet</span>
          <input value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={100} className={inputClass} />
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-bold text-[#64748B]">Adresse e-mail</span>
          <span className="flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 text-sm text-[#64748B]">
            <Mail className="h-4 w-4" /> <span className="truncate">{currentUser.email}</span>
          </span>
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
        <div className="space-y-1.5 sm:col-span-2">
          <PhoneNumberField id="account-phone" label="Téléphone WhatsApp (facultatif)" value={phone} onChange={setPhone} />
          {phone && (
            <button type="button" onClick={() => setPhone("")} className="text-xs font-bold text-[#64748B] hover:text-rose-700">
              Retirer ce numéro
            </button>
          )}
        </div>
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

function SecuritySection() {
  const { currentUser, updateAccountProfile, showToast } = useActuHome();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const hasPassword = currentUser?.hasPassword !== false;

  useEffect(() => {
    fetch("/api/auth/sessions", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => setSessions(j.sessions ?? []))
      .catch(() => setSessions([]));
  }, []);

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 10) {
      showToast("Le nouveau mot de passe doit contenir au moins 10 caractères.", "warning");
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast("Les deux mots de passe ne correspondent pas.", "warning");
      return;
    }
    setSaving(true);
    try {
      await updateAccountProfile({
        newPassword,
        currentPassword: hasPassword ? currentPassword : undefined,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      // Les autres sessions sont révoquées côté serveur après un changement de mot de passe.
      const response = await fetch("/api/auth/sessions", { cache: "no-store" });
      setSessions((await response.json()).sessions ?? []);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Modification impossible.", "error");
    } finally {
      setSaving(false);
    }
  };

  const revokeOthers = async () => {
    const response = await fetch("/api/auth/sessions", { method: "DELETE" });
    const result = await response.json();
    if (response.ok) {
      setSessions(result.sessions ?? []);
      showToast("Les autres appareils ont été déconnectés.", "info");
    }
  };

  return (
    <div className="space-y-5">
      <section className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#1E3A5F]" />
          <h2 className="text-base font-bold text-[#0F172A]">{hasPassword ? "Changer le mot de passe" : "Définir un mot de passe"}</h2>
        </div>
        {!hasPassword && (
          <p className="mt-1 text-xs text-[#64748B]">
            Vous vous connectez avec Google. Ajoutez un mot de passe pour pouvoir aussi vous connecter par e-mail.
          </p>
        )}
        <form onSubmit={changePassword} className="mt-4 grid gap-3 sm:max-w-md">
          {hasPassword && (
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Mot de passe actuel"
              aria-label="Mot de passe actuel"
              required
              className={inputClass}
            />
          )}
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Nouveau mot de passe (10 caractères min.)"
            aria-label="Nouveau mot de passe"
            required
            className={inputClass}
          />
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            placeholder="Confirmer le nouveau mot de passe"
            aria-label="Confirmer le nouveau mot de passe"
            required
            className={inputClass}
          />
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 w-fit items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Mettre à jour
          </button>
        </form>
      </section>

      <section className={`${cardClass} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Laptop className="h-4 w-4 text-[#1E3A5F]" />
            <h2 className="text-base font-bold text-[#0F172A]">Appareils connectés</h2>
          </div>
          {sessions.length > 1 && (
            <button type="button" onClick={() => void revokeOthers()} className="text-xs font-bold text-rose-700 hover:underline">
              Déconnecter les autres appareils
            </button>
          )}
        </div>
        <ul className="mt-3 divide-y divide-slate-100">
          {sessions.length === 0 && <li className="py-3 text-sm text-[#64748B]">Chargement…</li>}
          {sessions.map((session) => (
            <li key={session.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-[#0F172A]">
                  {describeUserAgent(session.userAgent)}
                  {session.isCurrent && (
                    <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                      Cet appareil
                    </span>
                  )}
                </p>
                <p className="text-xs text-[#64748B]">
                  {session.authProvider === "google" ? "Google" : "E-mail"} · connecté {formatRelativeDate(session.createdAt)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {currentUser && currentUser.role !== "admin" && (
        <EmailPreferencesSection initialOptIn={!currentUser.marketingOptOut} />
      )}
      {currentUser?.role !== "admin" && <DeleteAccountSection hasPassword={hasPassword} />}
    </div>
  );
}

function EmailPreferencesSection({ initialOptIn }: { initialOptIn: boolean }) {
  const [optIn, setOptIn] = useState(initialOptIn);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  async function toggle() {
    const next = !optIn;
    setSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/auth/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ marketingOptIn: next }),
      });
      if (!response.ok) throw new Error();
      setOptIn(next);
      setMessage(next ? "Vous recevrez nos actualités." : "Vous ne recevrez plus nos actualités.");
    } catch {
      setMessage("Enregistrement impossible. Réessayez.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-bold text-[#0F172A]">Actualités et offres par e-mail</h2>
          <p className="mt-1 text-xs leading-5 text-[#64748B]">
            Nouveautés de l’application, réductions et conseils. Les e-mails liés à votre compte (sécurité, paiements) sont toujours envoyés.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={optIn}
          aria-label="Recevoir les actualités par e-mail"
          disabled={saving}
          onClick={() => void toggle()}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 ${optIn ? "bg-[#1E3A5F]" : "bg-slate-300"}`}
        >
          <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${optIn ? "left-6" : "left-1"}`} />
        </button>
      </div>
      {message && <p className="mt-2 text-xs font-semibold text-[#1E3A5F]">{message}</p>}
    </section>
  );
}

function DeleteAccountSection({ hasPassword }: { hasPassword: boolean }) {
  const { showToast } = useActuHome();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [deleting, setDeleting] = useState(false);

  const deleteAccount = async (event: React.FormEvent) => {
    event.preventDefault();
    setDeleting(true);
    try {
      const response = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: hasPassword ? password : undefined, confirmation }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Suppression impossible.");
      try {
        localStorage.removeItem("actuhome:bootstrap-cache:v1");
        localStorage.removeItem("actuhome:publish-draft:v2");
      } catch {
        /* rien */
      }
      window.location.assign("/?compte=supprime");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Suppression impossible.", "error");
      setDeleting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-rose-200 bg-rose-50/40 p-5 sm:p-6">
      <div className="flex items-center gap-2">
        <Trash2 className="h-4 w-4 text-rose-700" />
        <h2 className="text-base font-bold text-rose-800">Supprimer mon compte</h2>
      </div>
      <p className="mt-1 text-xs text-rose-900/80">
        Action définitive : votre profil, vos favoris et, le cas échéant, votre profil vendeur, vos annonces,
        vos stories et vos photos seront supprimés.
      </p>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 inline-flex h-10 items-center rounded-xl border border-rose-300 bg-white px-4 text-sm font-bold text-rose-700 hover:bg-rose-50"
        >
          Supprimer mon compte…
        </button>
      ) : (
        <form onSubmit={deleteAccount} className="mt-4 grid gap-3 sm:max-w-md">
          {hasPassword && (
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              placeholder="Mot de passe actuel"
              aria-label="Mot de passe actuel"
              required
              className={inputClass}
            />
          )}
          <input
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            placeholder="Tapez SUPPRIMER pour confirmer"
            aria-label="Confirmation de suppression"
            required
            className={inputClass}
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={deleting || confirmation !== "SUPPRIMER"}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50"
            >
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Supprimer définitivement
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setPassword("");
                setConfirmation("");
              }}
              className="h-10 rounded-xl px-4 text-sm font-semibold text-[#64748B] hover:bg-white"
            >
              Annuler
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

function describeUserAgent(userAgent: string): string {
  const ua = userAgent || "";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /Chrome\//.test(ua)
    ? "Chrome"
    : /Firefox\//.test(ua)
    ? "Firefox"
    : /Safari\//.test(ua)
    ? "Safari"
    : "Navigateur";
  const os = /Android/.test(ua)
    ? "Android"
    : /iPhone|iPad/.test(ua)
    ? "iOS"
    : /Windows/.test(ua)
    ? "Windows"
    : /Mac OS/.test(ua)
    ? "macOS"
    : /Linux/.test(ua)
    ? "Linux"
    : "";
  return os ? `${browser} sur ${os}` : browser;
}

function BecomeSellerSection() {
  const { currentUser, data, completeSellerProfile, showToast } = useActuHome();
  const [accountType, setAccountType] = useState<"individual" | "agency">("individual");
  const [name, setName] = useState("");
  const [city, setCity] = useState(currentUser?.city || DEFAULT_CITY);
  const [neighborhood, setNeighborhood] = useState("");
  const [whatsapp, setWhatsapp] = useState(currentUser?.phoneWhatsapp ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [phoneCode, setPhoneCode] = useState<PhoneCodeRequest | null>(null);
  const router = useRouter();

  if (!currentUser) return null;

  const activate = async () => {
    await completeSellerProfile({
      accountType,
      agencyName: name.trim() || currentUser.fullName,
      city,
      neighborhood: neighborhood.trim() || "Centre",
      whatsappNumber: whatsapp.replace(/\D/g, ""),
    });
    router.push("/vendeur");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanPhone = whatsapp.replace(/\D/g, "");
    if (!/^243[0-9]{9}$/.test(cleanPhone)) {
      showToast("Saisissez un numéro WhatsApp valide.", "warning");
      return;
    }
    if (accountType === "agency" && name.trim().length < 2) {
      showToast("Indiquez le nom de votre agence.", "warning");
      return;
    }
    setSubmitting(true);
    try {
      const alreadyVerified = currentUser.whatsappVerified && currentUser.phoneWhatsapp === cleanPhone;
      if (data?.whatsappOtpRequired && !alreadyVerified) {
        setPhoneCode(await requestSellerPhoneCode(whatsapp));
        return;
      }
      await activate();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Activation impossible.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (phoneCode) {
    return (
      <section className={`${cardClass} p-6`}>
        <OtpVerification
          destination={phoneCode.destination}
          channel="whatsapp"
          developmentCode={phoneCode.developmentCode}
          onVerify={async (code) => {
            await verifySellerPhoneCode(whatsapp, code);
            await activate();
            setPhoneCode(null);
          }}
          onResend={async () => {
            const result = await requestSellerPhoneCode(whatsapp);
            setPhoneCode(result);
            return result.developmentCode;
          }}
        />
        <button type="button" onClick={() => setPhoneCode(null)} className="mt-4 text-xs font-semibold text-[#64748B] underline">
          Modifier mes informations
        </button>
      </section>
    );
  }

  return (
    <section id="devenir-vendeur" className={`${cardClass} p-5 sm:p-6`}>
      <h2 className="text-base font-bold text-[#0F172A]">Publier des biens sur ActuHome</h2>
      <p className="mt-1 text-sm text-[#64748B]">
        Activez gratuitement un profil professionnel. Vos favoris et votre compte sont conservés.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["individual", Store, "Vendeur particulier", "Je vends ou loue mes propres biens"],
              ["agency", Building2, "Agence immobilière", "Je gère un portefeuille de biens"],
            ] as const
          ).map(([value, Icon, title, text]) => (
            <button
              key={value}
              type="button"
              aria-pressed={accountType === value}
              onClick={() => setAccountType(value)}
              className={`flex items-start gap-3 rounded-2xl border p-4 text-left transition ${
                accountType === value
                  ? "border-[#1E3A5F] bg-[#1E3A5F]/[0.04] shadow-[0_0_0_1px_#1E3A5F]"
                  : "border-slate-200 hover:border-[#1E3A5F]/40"
              }`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-[#1E3A5F]" />
              <span>
                <span className="block text-sm font-bold text-[#0F172A]">{title}</span>
                <span className="mt-0.5 block text-xs text-[#64748B]">{text}</span>
              </span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 sm:col-span-2">
            <span className="text-xs font-bold text-[#64748B]">
              {accountType === "agency" ? "Nom de l'agence *" : "Nom affiché (facultatif)"}
            </span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              placeholder={accountType === "agency" ? "Ex. Horizon Immo" : currentUser.fullName}
              className={inputClass}
            />
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-bold text-[#64748B]">Ville</span>
            <select value={city} onChange={(e) => setCity(e.target.value)} className={inputClass}>
              {DRC_CITIES.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="text-xs font-bold text-[#64748B]">Commune / quartier</span>
            <input value={neighborhood} onChange={(e) => setNeighborhood(e.target.value)} maxLength={120} placeholder="Ex. Gombe" className={inputClass} />
          </label>
          <div className="space-y-1.5 sm:col-span-2">
            <PhoneNumberField id="seller-wa" label="Numéro WhatsApp professionnel *" value={whatsapp} onChange={setWhatsapp} />
            <span className="block text-[11px] text-[#64748B]">
              {data?.whatsappOtpRequired
                ? "Un code de confirmation sera envoyé sur ce numéro."
                : "Les acheteurs vous contacteront directement sur ce numéro."}
            </span>
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white hover:bg-[#162C49] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Activer mon profil {accountType === "agency" ? "agence" : "vendeur"}
        </button>
      </form>
    </section>
  );
}
