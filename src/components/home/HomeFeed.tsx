"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Building2,
  MapPin,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { AppDownloadBanner } from "@/components/app-download/AppDownloadBanner";
import { DynamicMap } from "@/components/map/DynamicMap";
import { FiltersPanel } from "@/components/properties/FiltersPanel";
import { PropertyCard } from "@/components/properties/PropertyCard";
import { RecentlyViewed } from "@/components/properties/RecentlyViewed";
import { PropertyCardSkeleton } from "@/components/ui/PropertySkeleton";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { useActuHome } from "@/context/ActuHomeContext";
import { useSiteSettings } from "@/lib/use-site-settings";
import { readPreferences } from "@/lib/preferences";
import { Agency, Property, PropertyFilters } from "@/types/actuhome";
import { DEFAULT_CURRENCY } from "@/lib/rdc";

function createFeedParams(
  filters: PropertyFilters,
  page: number,
  seenPropertyIds: string[] = []
): URLSearchParams {
  const params = new URLSearchParams({ page: String(page), pageSize: "24" });
  if (filters.query.trim()) params.set("q", filters.query.trim());
  if (filters.city !== "all") params.set("city", filters.city);
  if (filters.transactionType !== "all") {
    params.set("transactionType", filters.transactionType);
  }
  if (filters.propertyType !== "all") {
    params.set("propertyType", filters.propertyType);
  }
  params.set("currency", filters.currency);
  if (filters.minPrice) params.set("minPrice", filters.minPrice);
  if (filters.maxPrice) params.set("maxPrice", filters.maxPrice);
  if (filters.minSurface) params.set("minSurface", filters.minSurface);
  if (filters.minRooms) params.set("minRooms", filters.minRooms);
  if (filters.verifiedOnly) params.set("verifiedOnly", "true");
  if (seenPropertyIds.length) params.set("seen", seenPropertyIds.join(","));
  return params;
}

function filterLocally(properties: Property[], filters: PropertyFilters): Property[] {
  const q = filters.query.trim().toLowerCase();
  return properties.filter(
    (p) =>
      p.status === "active" &&
      (filters.transactionType === "all" || p.transactionType === filters.transactionType) &&
      (filters.propertyType === "all" || p.propertyType === filters.propertyType) &&
      (filters.city === "all" || p.city === filters.city) &&
      (!q || `${p.title} ${p.neighborhood} ${p.city}`.toLowerCase().includes(q))
  );
}

const DEFAULT_FILTERS: PropertyFilters = {
  query: "",
  transactionType: "all",
  propertyType: "all",
  city: "all",
  currency: DEFAULT_CURRENCY,
  minPrice: "",
  maxPrice: "",
  minSurface: "",
  minRooms: "",
  verifiedOnly: false,
};

/**
 * `directory` : liste d'annonces rendue côté serveur (liens lisibles par les moteurs de recherche).
 * `initialFeed` : premières annonces préparées par le serveur, affichées dans la page avant le
 * chargement du fil (affichage immédiat, notamment sur connexion lente). Le fil réel les remplace ensuite.
 */
export function HomeFeed({
  directory,
  initialFeed,
  newsSlot,
}: {
  directory?: React.ReactNode;
  initialFeed?: { properties: Property[]; agencies: Agency[] };
  /** Actualités immobilières affichées en bas du fil d'annonces (rendues côté serveur). */
  newsSlot?: React.ReactNode;
}) {
  const siteSettings = useSiteSettings();
  const { data, isLoading, error, refresh, currentUser, openAuthModal } =
    useActuHome();
  const [filters, setFilters] = useState<PropertyFilters>(DEFAULT_FILTERS);
  // Annonces du serveur : seulement sans filtre actif (sinon elles ne correspondraient pas à la recherche).
  const showInitialFeed =
    !!initialFeed && initialFeed.properties.length > 0 && JSON.stringify(filters) === JSON.stringify(DEFAULT_FILTERS);
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [filteredProperties, setFilteredProperties] = useState<Property[]>([]);
  const [feedPage, setFeedPage] = useState(0);
  const [feedTotalMatches, setFeedTotalMatches] = useState(0);
  const [feedHasMore, setFeedHasMore] = useState(false);
  const [feedLoading, setFeedLoading] = useState(true);
  const [feedError, setFeedError] = useState("");
  const [feedOffline, setFeedOffline] = useState(false);
  // La carte latérale n'existe que sur grand écran : on évite d'y charger des tuiles sur mobile.
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(min-width: 1024px)");
    const update = () => setIsDesktop(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const loadMoreControllerRef = useRef<AbortController | null>(null);
  const localPropertiesRef = useRef<Property[]>([]);
  localPropertiesRef.current = data?.properties ?? [];

  const availableCities = useMemo(() => {
    const set = new Set<string>();
    data?.properties.forEach((p) => {
      if (p.status === "active") set.add(p.city);
    });
    return Array.from(set).sort();
  }, [data?.properties]);

  // Préférences de l'utilisateur : devise du budget et ville, appliquées une fois à l'ouverture.
  const preferredCityRef = useRef("");
  const prefsAppliedRef = useRef(false);
  useEffect(() => {
    if (prefsAppliedRef.current || !data) return;
    prefsAppliedRef.current = true;
    const prefs = readPreferences();
    const city = prefs.city && availableCities.includes(prefs.city) ? prefs.city : "";
    preferredCityRef.current = city;
    if (city || prefs.currency !== DEFAULT_CURRENCY) {
      setFilters((prev) => ({ ...prev, ...(city ? { city } : {}), currency: prefs.currency }));
    }
  }, [data, availableCities]);

  useEffect(() => {
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    setFilteredProperties([]);
    setFeedPage(0);
    setFeedTotalMatches(0);
    setFeedHasMore(false);
    setFeedLoading(true);
    const timeout = window.setTimeout(async () => {
      setFeedLoading(true);
      setFeedError("");
      try {
        const response = await fetch(
          `/api/properties/feed?${createFeedParams(filters, 0)}`,
          { signal: controller.signal, cache: "no-store" }
        );
        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || "Impossible de charger les annonces.");
        }
        setFilteredProperties(result.properties as Property[]);
        setFeedOffline(false);
        setFeedPage(0);
        setFeedTotalMatches(Number(result.totalMatches));
        setFeedHasMore(Boolean(result.hasMore));
      } catch (requestError) {
        if (controller.signal.aborted) return;
        // Connexion faible : on affiche les annonces déjà enregistrées sur l'appareil.
        const local = filterLocally(localPropertiesRef.current, filters);
        if (local.length > 0) {
          setFilteredProperties(local);
          setFeedTotalMatches(local.length);
          setFeedOffline(true);
          return;
        }
        setFeedError(
          requestError instanceof Error
            ? requestError.message
            : "Impossible de charger les annonces."
        );
      } finally {
        if (!controller.signal.aborted) setFeedLoading(false);
      }
    }, 200);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
      loadMoreControllerRef.current?.abort();
    };
  }, [filters]);

  const loadMoreProperties = async () => {
    const nextPage = feedPage + 1;
    loadMoreControllerRef.current?.abort();
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    setFeedLoading(true);
    setFeedError("");
    try {
      const response = await fetch(
        `/api/properties/feed?${createFeedParams(
          filters,
          nextPage,
          filteredProperties.map((property) => property.id)
        )}`,
        { cache: "no-store", signal: controller.signal }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Impossible de charger les annonces suivantes.");
      }
      const existingIds = new Set(filteredProperties.map((property) => property.id));
      const nextProperties = (result.properties as Property[]).filter(
        (property) => !existingIds.has(property.id)
      );
      setFilteredProperties((current) => [...current, ...nextProperties]);
      setFeedPage(nextPage);
      setFeedTotalMatches(Number(result.totalMatches));
      setFeedHasMore(Boolean(result.hasMore));
    } catch (requestError) {
      if (controller.signal.aborted) return;
      setFeedError(
        requestError instanceof Error
          ? requestError.message
          : "Impossible de charger les annonces suivantes."
      );
    } finally {
      if (!controller.signal.aborted) setFeedLoading(false);
    }
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.transactionType !== "all") count++;
    if (filters.propertyType !== "all") count++;
    if (filters.city !== "all") count++;
    if (filters.currency !== DEFAULT_CURRENCY) count++;
    if (filters.minPrice || filters.maxPrice) count++;
    if (filters.minSurface) count++;
    if (filters.minRooms) count++;
    if (filters.verifiedOnly) count++;
    return count;
  }, [filters]);

  return (
    <AppShell
      searchQuery={filters.query}
      onSearchChange={(val) => setFilters((prev) => ({ ...prev, query: val }))}
      onOpenMobileFilters={() => setShowMobileFilters(true)}
      activeFilterCount={activeFilterCount}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Colonne gauche Desktop : Filtres + Espace Vendeur CTA */}
          <aside className="hidden lg:block lg:col-span-3 sticky top-20 space-y-4">
            <FiltersPanel
              filters={filters}
              onChange={setFilters}
              onReset={() => setFilters(DEFAULT_FILTERS)}
              availableCities={availableCities}
              resultsCount={feedTotalMatches}
            />

            <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-[#1E3A5F]" />
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Vous êtes agence ou vendeur ?
                </h3>
              </div>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Publiez vos biens, obtenez le{" "}
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#1877F2]">
                  Badge Bleu <VerifiedBadge size="sm" />
                </span>{" "}
                et recevez des prospects directement sur votre WhatsApp.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Link prefetch={false}
                  href="/publier"
                  className="h-9 rounded-xl bg-[#1E3A5F] hover:bg-[#162C49] text-white text-xs font-bold flex items-center justify-center"
                >
                  + Publier
                </Link>
                <Link prefetch={false}
                  href="/tarifs"
                  className="h-9 rounded-xl border border-[#F59E0B]/40 bg-[#FFF7E8] hover:bg-[#FFEFD2] text-[#B45309] text-xs font-bold flex items-center justify-center"
                >
                  Tarifs & Badge
                </Link>
              </div>
              {!currentUser && (
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="w-full h-9 rounded-xl border border-slate-200 bg-[#F8FAFC] hover:bg-slate-100 text-xs font-bold text-[#0F172A] cursor-pointer transition-colors"
                >
                  Continuer avec Google ou e-mail
                </button>
              )}
            </div>
          </aside>

          {/* Colonne centrale : Stories 24h + Quick Chips + Fil d'actualité */}
          <section className="lg:col-span-5 space-y-4 min-w-0">
            {!currentUser && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:hidden">
                <h1 className="text-[1.5rem] font-bold leading-tight text-[#0F172A]">{siteSettings.home.heroTitle}</h1>
                {siteSettings.home.heroSubtitle && (
                  <p className="mt-2 text-sm leading-6 text-[#475569]">{siteSettings.home.heroSubtitle}</p>
                )}
                <div className="mt-4 flex gap-2">
                  <Link prefetch={false} href="/carte" className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-4 text-sm font-semibold text-white hover:bg-[#162C49]">
                    <MapPin className="h-4 w-4" /> Voir la carte
                  </Link>
                  <Link prefetch={false} href="/publier" className="inline-flex h-11 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-[#0F172A] hover:bg-slate-50">
                    Publier une annonce
                  </Link>
                </div>
              </div>
            )}
            <AppDownloadBanner />

            <RecentlyViewed />

            {preferredCityRef.current && filters.city === preferredCityRef.current && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#1E3A5F]/15 bg-[#1E3A5F]/5 px-3.5 py-2 text-xs animate-fade-in">
                <span className="flex min-w-0 items-center gap-1.5 font-semibold text-[#0F172A]">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1E3A5F]" />
                  <span className="truncate">Annonces à {filters.city} (votre ville)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setFilters((prev) => ({ ...prev, city: "all" }))}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 font-bold text-[#1E3A5F] hover:bg-white"
                >
                  <X className="h-3 w-3" /> Toutes les villes
                </button>
              </div>
            )}

            {/* Filtres rapides mobiles / desktop */}
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
              {(
                [
                  { id: "all", label: "Tout" },
                  { id: "vente", label: "À vendre" },
                  { id: "location", label: "À louer" },
                  { id: "colocation", label: "Colocation" },
                  { id: "terrain", label: "Terrains" },
                ] as const
              ).map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({ ...prev, transactionType: chip.id }))
                  }
                  className={`h-9 px-4 rounded-full text-xs font-bold shrink-0 transition-all active:scale-95 cursor-pointer ${
                    filters.transactionType === chip.id
                      ? "bg-[#0F1E3A] text-white shadow-md shadow-[#0F1E3A]/20"
                      : "bg-white text-[#475569] border border-[#E7E1D8] hover:border-[#C5A059] hover:text-[#0F1E3A]"
                  }`}
                >
                  {chip.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    verifiedOnly: !prev.verifiedOnly,
                  }))
                }
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold shrink-0 inline-flex items-center gap-1.5 border transition-colors cursor-pointer ${
                  filters.verifiedOnly
                    ? "bg-[#1877F2]/10 border-[#1877F2] text-[#1877F2]"
                    : "bg-white border-slate-200 text-[#64748B]"
                }`}
              >
                <VerifiedBadge size="sm" />
                <span>Vérifiés</span>
              </button>
            </div>

            {/* État erreur */}
            {error && (
              <div className="bg-white rounded-2xl border border-rose-200 p-6 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                <p className="text-sm font-semibold text-[#0F172A]">{error}</p>
                <button
                  type="button"
                  onClick={() => void refresh()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Réessayer
                </button>
              </div>
            )}

            {feedOffline && (
              <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-semibold text-amber-800 animate-fade-in">
                Connexion faible : annonces enregistrées sur votre appareil. Elles seront actualisées automatiquement.
              </p>
            )}

            {feedError && (
              <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {feedError}
              </p>
            )}

            {/* État chargement */}
            {feedLoading && filteredProperties.length === 0 && (
              showInitialFeed ? (
                <div className="space-y-4">
                  {initialFeed!.properties.map((property, index) => (
                    <PropertyCard
                      key={property.id}
                      property={property}
                      priority={index === 0}
                      agencyFallback={initialFeed!.agencies.find((a) => a.id === property.agencyId)}
                    />
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  <PropertyCardSkeleton />
                  <PropertyCardSkeleton />
                </div>
              )
            )}

            {/* Liste vide */}
            {!feedLoading &&
              !error &&
              !feedError &&
              !feedLoading &&
              filteredProperties.length === 0 && (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                <Sparkles className="w-8 h-8 text-[#1E3A5F] mx-auto" />
                <h3 className="text-base font-bold text-[#0F172A]">
                  Aucun bien ne correspond à ces critères
                </h3>
                <p className="text-sm text-[#64748B]">
                  Essayez d&apos;élargir votre budget ou de désactiver certains filtres.
                </p>
                <button
                  type="button"
                  onClick={() => setFilters(DEFAULT_FILTERS)}
                  className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
                >
                  Réinitialiser les filtres
                </button>
              </div>
            )}

            {/* Fil de biens */}
            {filteredProperties.length > 0 && (
              <div className="stagger space-y-4">
                {filteredProperties.map((property, index) => (
                  <PropertyCard
                    key={property.id}
                    property={property}
                    trackSponsoredImpression
                    priority={index === 0}
                  />
                ))}
              </div>
            )}
            {feedHasMore && (
              <button
                type="button"
                onClick={() => void loadMoreProperties()}
                disabled={feedLoading}
                className="w-full h-12 rounded-2xl border border-slate-200 bg-white text-sm font-bold text-[#1E3A5F] shadow-sm hover:bg-slate-50 active:scale-[0.99] transition disabled:opacity-50"
              >
                {feedLoading ? "Chargement…" : "Charger plus d’annonces"}
              </button>
            )}
            {newsSlot}
          </section>

          {/* Colonne droite Desktop : Carte interactive côte à côte */}
          <aside className="hidden lg:block lg:col-span-4 sticky top-20 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-3 shadow-2xs space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#1E3A5F]" />
                  <h2 className="text-sm font-bold text-[#0F172A]">
                    Carte interactive
                  </h2>
                </div>
                <Link prefetch={false}
                  href="/carte"
                  className="text-xs font-semibold text-[#1E3A5F] hover:underline"
                >
                  Plein écran →
                </Link>
              </div>

              {isDesktop && (
                <DynamicMap
                  properties={filteredProperties}
                  heightClass="h-[520px]"
                />
              )}
            </div>
          </aside>
        </div>
      </div>

      {directory}

      {/* Drawer Filtres Mobile */}
      {showMobileFilters && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-xs lg:hidden flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl sm:rounded-3xl bg-white pb-[env(safe-area-inset-bottom)]">
            <FiltersPanel
              filters={filters}
              onChange={setFilters}
              onReset={() => setFilters(DEFAULT_FILTERS)}
              availableCities={availableCities}
              resultsCount={feedTotalMatches}
              onCloseMobile={() => setShowMobileFilters(false)}
            />
          </div>
        </div>
      )}
    </AppShell>
  );
}
