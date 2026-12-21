"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Film,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  MapPin,
  MessageCircle,
  Newspaper,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { AuthModal } from "@/components/auth/AuthModal";
import { ActuHomeLogo } from "@/components/ActuHomeLogo";
import { useActuHome } from "@/context/ActuHomeContext";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { MaintenanceScreen, SiteAnnouncement } from "@/components/layout/SiteAnnouncement";
import { CompareTray } from "@/components/layout/ThemeToggle";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { useSiteSettings } from "@/lib/use-site-settings";

interface AppShellProps {
  children: React.ReactNode;
  searchQuery?: string;
  onSearchChange?: (val: string) => void;
  onOpenMobileFilters?: () => void;
  activeFilterCount?: number;
  hideMobileBottomNav?: boolean;
}

export function AppShell({
  children,
  searchQuery,
  onSearchChange,
  onOpenMobileFilters,
  activeFilterCount = 0,
  hideMobileBottomNav = false,
}: AppShellProps) {
  const pathname = usePathname();
  // Pied de page sur les pages publiques (pas dans l'administration, les vidéos plein écran ou l'inscription).
  const showFooter = !["/admin", "/reels", "/onboarding"].some((p) => pathname.startsWith(p));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);
  const {
    toast,
    data,
    currentUser,
    currentUserAgency,
    openAuthModal,
    logout,
  } = useActuHome();

  const settings = useSiteSettings();
  const reelsEnabled = settings.features.reelsEnabled;
  const isAdmin = currentUser?.role === "admin";
  // Le mode maintenance n'empêche jamais l'administrateur de travailler ni de se connecter.
  const maintenanceActive =
    settings.maintenance.enabled &&
    !isAdmin &&
    !["/login", "/connexion", "/register", "/admin", "/desabonnement"].some((path) => pathname.startsWith(path));
  const support = settings.contact;

  const openVerifications =
    data?.verificationRequests.filter((v) => v.status === "pending" || v.status === "pending_review").length ?? 0;
  const openReports =
    data?.reports.filter((r) => r.status === "open").length ?? 0;
  const adminAlerts = openVerifications + openReports;

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenuOpen(false);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);
    mobileMenuRef.current
      ?.querySelector<HTMLAnchorElement>("a, button")
      ?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const isNavActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname.startsWith(href);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#0F172A] flex flex-col">
      {/* Desktop & Mobile Top Navigation */}
      <header
        className={`sticky top-0 z-50 pt-[env(safe-area-inset-top)] backdrop-blur-xl transition-[background-color,box-shadow,border-color] duration-300 border-b ${
          scrolled
            ? "bg-white/85 border-[#E9E2D6] shadow-[0_10px_30px_-18px_rgba(15,30,58,0.22)]"
            : "bg-[#FAF8F5]/92 border-[#EFE9DF]"
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-[4.25rem] flex items-center justify-between gap-3">
          {/* Logo */}
          <Link prefetch={false} href="/" className="flex items-center gap-2 shrink-0 group">
            {/* Avec la navigation ordinateur (xl), le sous-titre est masqué pour laisser sa place à la recherche. */}
            <ActuHomeLogo
              subtitle="Immobilier social • Direct WhatsApp"
              className="h-7 w-auto sm:h-9 xl:h-7"
              subtitleClassName="hidden sm:inline xl:hidden"
            />
          </Link>

          {/* Compact Search Bar (Mobile + Desktop) */}
          {onSearchChange ? (
            <div className="flex min-w-0 flex-1 max-w-md items-center gap-2">
              <div className="relative min-w-0 flex-1">
                <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery ?? ""}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Quartier, ville, villa, studio..."
                  className="w-full h-9 sm:h-10 pl-9 pr-3 rounded-full bg-[#F8FAFC] border border-slate-200 text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:border-[#1E3A5F] focus:bg-white transition-colors"
                />
              </div>
              {onOpenMobileFilters && (
                <button
                  type="button"
                  onClick={onOpenMobileFilters}
                  className="lg:hidden relative inline-flex items-center justify-center w-9 h-9 rounded-full border border-slate-200 bg-white text-[#1E3A5F] hover:bg-slate-50 shrink-0"
                  aria-label="Filtres"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {activeFilterCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#1E3A5F] text-white text-[10px] font-bold flex items-center justify-center">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
              )}
            </div>
          ) : (
            <div className="hidden min-w-0 md:flex flex-1 max-w-md">
              <Link prefetch={false}
                href="/"
                className="w-full min-w-0 overflow-hidden whitespace-nowrap h-10 px-4 xl:px-3 rounded-full bg-[#F8FAFC] border border-slate-200 text-sm text-[#64748B] flex items-center gap-2 xl:gap-1.5 hover:border-[#1E3A5F] transition-colors"
              >
                <Search className="w-4 h-4 shrink-0" />
                {/* Avec la navigation ordinateur (xl), la place est comptée : libellé court. */}
                <span className="truncate xl:hidden">Rechercher un bien, un quartier...</span>
                <span className="hidden truncate xl:inline">Rechercher</span>
              </Link>
            </div>
          )}

          {/* Desktop Navigation Links */}
          <nav className="hidden xl:flex items-center gap-1 lg:gap-1.5">
            <Link prefetch={false}
              href="/"
              className={`ah-nav-link ${isNavActive("/") ? "is-active" : ""}`}
            >
              <Home className="w-4 h-4" />
              <span>Accueil</span>
            </Link>
            <Link prefetch={false}
              href="/carte"
              className={`ah-nav-link ${isNavActive("/carte") ? "is-active" : ""}`}
            >
              <MapPin className="w-4 h-4" />
              <span>Carte</span>
            </Link>
            {reelsEnabled && (
            <Link prefetch={false}
              href="/reels"
              className={`ah-nav-link ${isNavActive("/reels") ? "is-active" : ""}`}
            >
              <Film className="w-4 h-4" />
              <span>Vidéos</span>
            </Link>
            )}
            {currentUser?.role !== "client" && currentUser?.role !== "admin" && (
              <Link prefetch={false}
                href="/tarifs"
                className={`ah-nav-link ${isNavActive("/tarifs") ? "is-active" : ""}`}
              >
                <Sparkles className="w-4 h-4 text-[#F59E0B]" />
                <span>Tarifs & Badge</span>
              </Link>
            )}
            {(currentUserAgency || !currentUser) && (
              <Link prefetch={false}
                href="/vendeur"
                className={`ah-nav-link ${isNavActive("/vendeur") ? "is-active" : ""}`}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>
                  {currentUserAgency ? "Tableau de bord" : "Espace Pro"}
                </span>
              </Link>
            )}
            {currentUser?.role === "admin" && (
            <Link prefetch={false}
              href="/admin"
              className={`relative ah-nav-link ${isNavActive("/admin") ? "is-active" : ""}`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Admin</span>
              {adminAlerts > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#F59E0B] text-white tabular-nums">
                  {adminAlerts}
                </span>
              )}
            </Link>
            )}
            <span className="ml-1">
            </span>
            <Link prefetch={false}
              href="/publier"
              className="ah-btn-primary ml-2 h-10 px-4 rounded-full text-sm font-bold bg-[#1E3A5F] hover:bg-[#162C49] text-white flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4 text-[#E8D3A3]" />
              <span>Publier</span>
            </Link>

            {currentUser ? (
              <details className="relative ml-1">
                <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-full border border-[#E2DACD] bg-white pl-1.5 pr-3 transition-colors hover:border-[#C5A059] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E3A5F]">
                  <img
                    loading="lazy"
                    decoding="async"
                    src={currentUser.avatarUrl}
                    alt=""
                    className="w-6 h-6 rounded-full object-cover"
                  />
                  <span className="max-w-[96px] truncate text-xs font-bold text-[#0F172A]">
                    {currentUser.fullName.split(" ")[0]}
                  </span>
                  {currentUserAgency?.isVerified && <VerifiedBadge />}
                  <span className="sr-only">Ouvrir le menu du compte</span>
                </summary>
                <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-2xl border border-[#ECE6DD] bg-white p-1.5 shadow-xl animate-scale-in">
                  {currentUserAgency && (
                    <Link prefetch={false}
                      href="/vendeur"
                      className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                      Tableau de bord
                    </Link>
                  )}
                  <Link prefetch={false}
                    href="/profil"
                    className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC]"
                  >
                    <User className="h-4 w-4 text-[#64748B]" aria-hidden="true" />
                    Mon compte
                  </Link>
                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-medium text-[#DC2626] hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Se déconnecter
                  </button>
                </div>
              </details>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="ml-1 h-10 px-4 rounded-full border border-[#E2DACD] bg-white hover:border-[#C5A059] text-sm font-bold text-[#0F1E3A] inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Connexion</span>
              </button>
            )}
          </nav>

          <button
            type="button"
            className="relative z-[60] inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E3A5F] transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 xl:hidden"
            aria-label={mobileMenuOpen ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="actuhome-mobile-menu"
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>

        {mobileMenuOpen && (
          <>
            <button
              type="button"
              aria-label="Fermer le menu"
              tabIndex={-1}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-x-0 top-14 bottom-0 z-40 bg-slate-950/35 backdrop-blur-[2px] xl:hidden animate-fade-in"
            />
            <div
              id="actuhome-mobile-menu"
              ref={mobileMenuRef}
              role="dialog"
              aria-modal="true"
              aria-label="Menu de navigation"
              className="absolute left-0 right-0 top-full z-50 max-h-[calc(100dvh-8rem)] overflow-y-auto overscroll-contain rounded-b-3xl border-t border-slate-100 bg-white px-4 pb-6 pt-3 shadow-2xl xl:hidden animate-fade-up sm:left-auto sm:right-4 sm:w-96 sm:rounded-3xl sm:border sm:mt-2"
            >
              {currentUser ? (
                <div className="mb-3 flex items-center gap-3 rounded-2xl bg-[#F8FAFC] p-3">
                  <span className="relative shrink-0">
                    <img
                      loading="lazy"
                      decoding="async"
                      src={currentUser.avatarUrl}
                      alt=""
                      className="h-11 w-11 rounded-full border border-slate-200 object-cover"
                    />
                    {currentUserAgency?.isVerified && (
                      <span className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5">
                        <VerifiedBadge size="sm" />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#0F172A]">
                      {currentUser.fullName}
                    </span>
                    <span className="block truncate text-xs text-[#64748B]">
                      {currentUser.email}
                    </span>
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    openAuthModal("login");
                  }}
                  className="mb-3 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#1E3A5F] px-4 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/20"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Se connecter / Créer un compte
                </button>
              )}

              <nav aria-label="Navigation principale" className="grid gap-1 stagger">
                {[
                  { href: "/", label: "Accueil", icon: Home },
                  { href: "/carte", label: "Carte des biens", icon: MapPin },
                  ...(reelsEnabled ? [{ href: "/reels", label: "Vidéos & visites", icon: Film }] : []),
                  { href: "/actualites", label: "Actualités immobilières", icon: Newspaper },
                  ...(!currentUser || currentUserAgency
                    ? [
                        {
                          href: "/vendeur",
                          label: currentUserAgency
                            ? "Tableau de bord"
                            : "Espace professionnel",
                          icon: LayoutDashboard,
                        },
                      ]
                    : []),
                  ...(currentUser?.role !== "client" && currentUser?.role !== "admin"
                    ? [{ href: "/tarifs", label: "Tarifs, boosts & Badge Bleu", icon: Sparkles }]
                    : []),
                  { href: "/profil", label: "Mon compte", icon: User },
                  { href: "/publier", label: "Publier un bien", icon: Plus },
                  ...(currentUser?.role === "admin"
                    ? [{ href: "/admin", label: "Administration", icon: ShieldCheck }]
                    : []),
                ].map(({ href, label, icon: Icon }) => (
                  <Link prefetch={false}
                    key={href}
                    href={href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isNavActive(href) ? "page" : undefined}
                    className={`flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#1E3A5F]/15 ${
                      isNavActive(href)
                        ? "bg-[#1E3A5F]/8 text-[#1E3A5F]"
                        : "text-slate-700 hover:bg-slate-50"
                    }`}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    {href === "/admin" && adminAlerts > 0 && (
                      <span className="rounded-full bg-[#F59E0B] px-2 py-0.5 text-[10px] font-bold text-white">
                        {adminAlerts}
                      </span>
                    )}
                    {href === "/profil" && currentUserAgency?.isVerified && (
                      <VerifiedBadge size="sm" />
                    )}
                  </Link>
                ))}
              </nav>

              <div className="mt-3">
                {currentUser && (
                  <Link
                    prefetch={false}
                    href="/profil#apparence"
                    onClick={() => setMobileMenuOpen(false)}
                    className="mt-1 flex min-h-10 items-center justify-center rounded-xl text-xs font-bold text-[#1E3A5F] hover:bg-slate-50"
                  >
                    Couleur, taille du texte et autres préférences →
                  </Link>
                )}
              </div>

              {(support.supportWhatsapp || support.supportEmail) && (
                <a
                  href={
                    support.supportWhatsapp
                      ? `https://wa.me/${support.supportWhatsapp}`
                      : `mailto:${support.supportEmail}`
                  }
                  target={support.supportWhatsapp ? "_blank" : undefined}
                  rel={support.supportWhatsapp ? "noopener noreferrer" : undefined}
                  className="mt-1 flex min-h-12 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span className="flex-1">Contacter le support</span>
                </a>
              )}

              <p className="mt-3 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-3 text-xs text-[#64748B]">
                <Link prefetch={false} href="/a-propos" onClick={() => setMobileMenuOpen(false)} className="font-semibold hover:text-[#1E3A5F] hover:underline">
                  À propos
                </Link>
                <span aria-hidden="true">·</span>
                <Link prefetch={false} href="/conditions" onClick={() => setMobileMenuOpen(false)} className="font-semibold hover:text-[#1E3A5F] hover:underline">
                  Conditions d&apos;utilisation
                </Link>
                <span aria-hidden="true">·</span>
                <Link prefetch={false} href="/confidentialite" onClick={() => setMobileMenuOpen(false)} className="font-semibold hover:text-[#1E3A5F] hover:underline">
                  Confidentialité
                </Link>
              </p>

              {currentUser && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    void logout();
                  }}
                  className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-xl border-t border-slate-100 px-3 pt-3 text-sm font-semibold text-[#DC2626] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-rose-100"
                >
                  <LogOut className="h-5 w-5" aria-hidden="true" />
                  Se déconnecter
                </button>
              )}
            </div>
          </>
        )}
      </header>

      {!maintenanceActive && <SiteAnnouncement announcement={settings.announcement} />}
      {isAdmin && settings.maintenance.enabled && (
        <div className="bg-amber-100 px-3 py-1.5 text-center text-xs font-bold text-amber-900">
          Mode maintenance actif : les visiteurs voient l&apos;écran de maintenance.{" "}
          <Link prefetch={false} href="/admin?tab=settings" className="underline">
            Désactiver
          </Link>
        </div>
      )}

      {/* Main Content */}
      <main className={`min-w-0 flex-1 ${hideMobileBottomNav || showFooter ? "" : "pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-10"}`}>
        <div key={pathname} className="animate-page">
          {maintenanceActive ? (
            <MaintenanceScreen message={settings.maintenance.message} supportEmail={support.supportEmail} />
          ) : (
            children
          )}
        </div>
      </main>

      {showFooter && <SiteFooter settings={settings} padForBottomNav={!hideMobileBottomNav} />}

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] md:bottom-6 right-4 left-4 md:left-auto md:max-w-sm z-[70] pointer-events-none"
        >
          <div
            key={toast.id}
            className={`px-4 py-3.5 rounded-2xl shadow-[0_18px_40px_-14px_rgba(15,30,58,0.35)] border text-sm font-semibold flex items-center gap-3 bg-white/95 backdrop-blur animate-pop-in ${
              toast.tone === "success"
                ? "border-[#25D366]/40 text-[#0F172A]"
                : toast.tone === "warning"
                ? "border-[#F59E0B]/40 text-[#0F172A]"
                : toast.tone === "error"
                ? "border-rose-300 text-rose-800"
                : "border-[#1E3A5F]/20 text-[#0F172A]"
            }`}
          >
            <span
              className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                toast.tone === "success"
                  ? "bg-[#25D366]"
                  : toast.tone === "warning"
                  ? "bg-[#F59E0B]"
                  : toast.tone === "error"
                  ? "bg-rose-500"
                  : "bg-[#1877F2]"
              }`}
            />
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {!pathname.startsWith("/comparer") && !pathname.startsWith("/admin") && <CompareTray raised={!hideMobileBottomNav} />}

      {/* Auth Modal (Création de compte / Google) */}
      <AuthModal />

      {/* Mobile Fixed Bottom Navigation (5 Onglets) */}
      {!hideMobileBottomNav && (
        <nav
          aria-label="Navigation mobile"
          className={`md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/92 backdrop-blur-xl border-t border-[#ECE6DD] shadow-[0_-12px_30px_-20px_rgba(15,30,58,0.3)] px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] grid items-end ${reelsEnabled ? "grid-cols-5" : "grid-cols-4"}`}
        >
          <Link prefetch={false}
            href="/"
            className={`ah-tab relative flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-1 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 ${
              isNavActive("/") ? "is-active text-[#0F1E3A]" : "text-[#7A8494]"
            }`}
          >
            <Home className={`w-5 h-5 ${isNavActive("/") ? "stroke-[2.5]" : ""}`} />
            <span className="ah-nav-label">Accueil</span>
          </Link>

          <Link prefetch={false}
            href="/carte"
            className={`ah-tab relative flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-1 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 ${
              isNavActive("/carte") ? "is-active text-[#0F1E3A]" : "text-[#7A8494]"
            }`}
          >
            <MapPin className={`w-5 h-5 ${isNavActive("/carte") ? "stroke-[2.5]" : ""}`} />
            <span className="ah-nav-label">Carte</span>
          </Link>

          <Link prefetch={false}
            href="/publier"
            className="flex min-w-0 flex-col items-center -mt-4"
            aria-label="Publier un bien ou une story"
          >
            <div className="w-12 h-12 rounded-full bg-[#0F1E3A] text-white flex items-center justify-center shadow-md ring-4 ring-white transition-transform active:scale-90">
              <Plus className="w-6 h-6 text-[#E8D3A3]" />
            </div>
            <span className="ah-nav-label text-[11px] font-bold text-[#1E3A5F] mt-0.5">Publier</span>
          </Link>

          {reelsEnabled && (
          <Link prefetch={false}
            href="/reels"
            className={`ah-tab relative flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-1 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 ${
              isNavActive("/reels") ? "is-active text-[#0F1E3A]" : "text-[#7A8494]"
            }`}
          >
            <Film className={`w-5 h-5 ${isNavActive("/reels") ? "stroke-[2.5]" : ""}`} />
            <span className="ah-nav-label">Vidéos</span>
          </Link>
          )}

          <Link prefetch={false}
            href="/profil"
            aria-label="Mon compte"
            className={`ah-tab relative flex min-w-0 flex-col items-center gap-0.5 px-0.5 py-1 rounded-xl text-[11px] font-semibold transition-colors active:scale-95 ${
              isNavActive("/profil") || isNavActive("/vendeur")
                ? "is-active text-[#0F1E3A]"
                : "text-[#7A8494]"
            }`}
          >
            <User
              className={`w-5 h-5 ${
                isNavActive("/profil") || isNavActive("/vendeur")
                  ? "stroke-[2.5]"
                  : ""
              }`}
            />
            <span className="ah-nav-label">
              <span className="ah-nav-long">Mon compte</span>
              <span className="ah-nav-short" aria-hidden="true">Compte</span>
            </span>
          </Link>
        </nav>
      )}
    </div>
  );
}
