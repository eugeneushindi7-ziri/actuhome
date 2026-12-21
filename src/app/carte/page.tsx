"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { List, Map as MapIcon, Search, SlidersHorizontal, Sparkles, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { DynamicMap } from "@/components/map/DynamicMap";
import type { MapBounds } from "@/components/map/InteractiveMap";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { useActuHome } from "@/context/ActuHomeContext";
import { isCoordinateInDrc } from "@/lib/drc-geometry";
import { formatPrice } from "@/lib/whatsapp";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";
import { Property, PropertyType, TransactionType } from "@/types/actuhome";

const TRANSACTIONS: Array<{ value: TransactionType | "all"; label: string }> = [
  { value: "all", label: "Tout" },
  { value: "vente", label: "Vente" },
  { value: "location", label: "Location" },
  { value: "colocation", label: "Colocation" },
  { value: "terrain", label: "Terrain" },
];

const PROPERTY_TYPES: Array<{ value: PropertyType | "all"; label: string }> = [
  { value: "all", label: "Tous les types" },
  { value: "maison", label: "Maisons & villas" },
  { value: "appartement", label: "Appartements" },
  { value: "studio", label: "Studios" },
  { value: "bureau", label: "Bureaux" },
  { value: "terrain", label: "Terrains" },
];

type SortOrder = "recent" | "price_asc" | "price_desc";

const selectClass =
  "h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs font-semibold text-[#0F172A] focus:border-[#1E3A5F] focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10";

export default function CartePage() {
  const { data, isLoading } = useActuHome();
  const [query, setQuery] = useState("");
  const [city, setCity] = useState("all");
  const [transaction, setTransaction] = useState<TransactionType | "all">("all");
  const [propertyType, setPropertyType] = useState<PropertyType | "all">("all");
  const [maxPrice, setMaxPrice] = useState("");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [sort, setSort] = useState<SortOrder>("recent");
  const [limitToView, setLimitToView] = useState(false);
  const [bounds, setBounds] = useState<MapBounds | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const itemRefs = useRef(new Map<string, HTMLElement>());

  const agenciesById = useMemo(
    () => new Map((data?.agencies ?? []).map((agency) => [agency.id, agency])),
    [data?.agencies]
  );

  const cities = useMemo(() => {
    const set = new Set<string>();
    data?.properties.forEach((p) => p.status === "active" && set.add(p.city));
    return Array.from(set).sort((a, b) => a.localeCompare(b, "fr"));
  }, [data?.properties]);

  // Biens correspondant aux filtres (servent aussi aux marqueurs).
  const filtered = useMemo(() => {
    if (!data) return [];
    const needle = query.trim().toLowerCase();
    const max = Number(maxPrice.replace(/\s/g, ""));
    const list = data.properties.filter((p) => {
      if (p.status !== "active" || !isCoordinateInDrc(p.latitude, p.longitude)) return false;
      const agency = agenciesById.get(p.agencyId);
      if (agency?.isSuspended) return false;
      if (verifiedOnly && !agency?.isVerified) return false;
      if (city !== "all" && p.city !== city) return false;
      if (transaction !== "all" && p.transactionType !== transaction) return false;
      if (propertyType !== "all" && p.propertyType !== propertyType) return false;
      if (maxPrice && Number.isFinite(max) && max > 0 && p.price > max) return false;
      if (
        needle &&
        ![p.title, p.neighborhood, p.city, p.refCode, agency?.name ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      ) {
        return false;
      }
      return true;
    });
    const sorted = [...list];
    if (sort === "price_asc") sorted.sort((a, b) => a.price - b.price);
    else if (sort === "price_desc") sorted.sort((a, b) => b.price - a.price);
    else
      sorted.sort(
        (a, b) =>
          Number(b.isSponsored) - Number(a.isSponsored) ||
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    return sorted;
  }, [data, agenciesById, query, city, transaction, propertyType, maxPrice, verifiedOnly, sort]);

  // Liste : éventuellement restreinte à la zone visible de la carte.
  const listed = useMemo(() => {
    if (!limitToView || !bounds) return filtered;
    return filtered.filter(
      (p) =>
        p.latitude <= bounds.north &&
        p.latitude >= bounds.south &&
        p.longitude <= bounds.east &&
        p.longitude >= bounds.west
    );
  }, [filtered, limitToView, bounds]);

  useEffect(() => {
    if (selectedId && !filtered.some((p) => p.id === selectedId)) setSelectedId(null);
  }, [filtered, selectedId]);

  // Fait défiler la liste jusqu'au bien choisi sur la carte.
  useEffect(() => {
    if (!selectedId) return;
    itemRefs.current.get(selectedId)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [selectedId]);

  const activeFilterCount = [
    city !== "all",
    transaction !== "all",
    propertyType !== "all",
    Boolean(maxPrice),
    verifiedOnly,
  ].filter(Boolean).length;

  const resetFilters = () => {
    setQuery("");
    setCity("all");
    setTransaction("all");
    setPropertyType("all");
    setMaxPrice("");
    setVerifiedOnly(false);
  };

  const filterControls = (
    <>
      <select value={city} onChange={(e) => setCity(e.target.value)} className={selectClass} aria-label="Ville">
        <option value="all">Toutes les villes</option>
        {cities.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <select
        value={propertyType}
        onChange={(e) => setPropertyType(e.target.value as PropertyType | "all")}
        className={selectClass}
        aria-label="Type de bien"
      >
        {PROPERTY_TYPES.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </select>
      <input
        inputMode="numeric"
        value={maxPrice}
        onChange={(e) => setMaxPrice(e.target.value.replace(/[^\d\s]/g, ""))}
        placeholder="Prix max"
        aria-label="Prix maximum"
        className={`${selectClass} w-32 font-medium placeholder:text-[#94A3B8]`}
      />
      <button
        type="button"
        onClick={() => setVerifiedOnly((v) => !v)}
        aria-pressed={verifiedOnly}
        className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
          verifiedOnly
            ? "border-[#1877F2] bg-[#1877F2]/10 text-[#1877F2]"
            : "border-slate-200 bg-white text-[#64748B] hover:border-slate-300"
        }`}
      >
        <VerifiedBadge size="sm" />
        Vérifiés
      </button>
    </>
  );

  return (
    <AppShell hideMobileBottomNav={false}>
      <h1 className="sr-only">Carte des biens immobiliers à louer et à vendre en RDC</h1>
      <div className="flex h-[calc(100dvh-3.5rem-5rem-env(safe-area-inset-bottom))] flex-col md:h-[calc(100dvh-4rem-2.5rem)]">
        {/* Barre de recherche et filtres */}
        <div className="border-b border-slate-200/80 bg-white">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-2 px-3 py-3 sm:px-5">
            <div className="relative min-w-[200px] flex-1 md:max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Quartier, ville, référence, agence…"
                aria-label="Rechercher sur la carte"
                className="h-10 w-full rounded-xl border border-slate-200 bg-[#F8FAFC] pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E3A5F] focus:bg-white focus:outline-none focus:ring-4 focus:ring-[#1E3A5F]/10"
              />
            </div>
            <div className="no-scrollbar flex items-center gap-1 overflow-x-auto rounded-xl bg-[#F1F5F9] p-1">
              {TRANSACTIONS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTransaction(t.value)}
                  aria-pressed={transaction === t.value}
                  className={`h-8 shrink-0 rounded-lg px-3 text-xs font-bold transition ${
                    transaction === t.value ? "bg-white text-[#0F172A] shadow-sm" : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="hidden items-center gap-2 lg:flex">{filterControls}</div>
            <button
              type="button"
              onClick={() => setFiltersOpen((open) => !open)}
              aria-expanded={filtersOpen}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#0F172A] lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" />
              Filtres
              {activeFilterCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#1E3A5F] px-1 text-[10px] text-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
            {(activeFilterCount > 0 || query) && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-10 items-center gap-1 px-2 text-xs font-semibold text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-3.5 w-3.5" />
                Effacer
              </button>
            )}
          </div>
          {filtersOpen && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-3 sm:px-5 lg:hidden">
              {filterControls}
            </div>
          )}
        </div>

        {/* Liste + carte */}
        <div className="relative mx-auto grid min-h-0 w-full max-w-[1600px] flex-1 md:grid-cols-[minmax(340px,420px)_1fr]">
          <aside
            className={`min-h-0 flex-col border-r border-slate-200/80 bg-[#F8FAFC] md:flex ${
              mobileView === "list" ? "flex" : "hidden"
            }`}
            aria-label="Résultats"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-4 py-2.5">
              <p className="text-xs font-semibold tabular-nums text-[#0F172A]">
                {isLoading ? "Chargement…" : `${listed.length} ${listed.length > 1 ? "biens" : "bien"}`}
                {limitToView && bounds && !isLoading && (
                  <span className="font-normal text-[#64748B]"> dans la zone</span>
                )}
              </p>
              <div className="flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-[#64748B]">
                  <input
                    type="checkbox"
                    checked={limitToView}
                    onChange={(e) => setLimitToView(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#1E3A5F]"
                  />
                  Zone visible
                </label>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value as SortOrder)}
                  aria-label="Trier"
                  className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-[#0F172A]"
                >
                  <option value="recent">Pertinence</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                </select>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-28 animate-pulse rounded-2xl bg-slate-200/70" />
                ))
              ) : listed.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center">
                  <p className="text-sm font-bold text-[#0F172A]">Aucun bien trouvé</p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {limitToView
                      ? "Déplacez la carte ou décochez « Zone visible »."
                      : "Élargissez vos filtres pour voir plus de biens."}
                  </p>
                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 text-xs font-bold text-[#1E3A5F] underline"
                    >
                      Réinitialiser les filtres
                    </button>
                  )}
                </div>
              ) : (
                listed.map((property) => (
                  <MapListItem
                    key={property.id}
                    property={property}
                    agencyName={agenciesById.get(property.agencyId)?.name}
                    verified={Boolean(agenciesById.get(property.agencyId)?.isVerified)}
                    selected={selectedId === property.id}
                    registerRef={(el) => {
                      if (el) itemRefs.current.set(property.id, el);
                      else itemRefs.current.delete(property.id);
                    }}
                    onHover={setHoveredId}
                    onSelect={(id) => {
                      setSelectedId(id);
                      setMobileView("map");
                    }}
                  />
                ))
              )}
            </div>
          </aside>

          <div className={`relative min-h-0 ${mobileView === "map" ? "block" : "hidden"} md:block`}>
            {isLoading ? (
              <div className="h-full w-full animate-pulse bg-slate-200" />
            ) : (
              <DynamicMap
                properties={filtered}
                heightClass="h-full"
                rounded={false}
                selectedId={selectedId}
                hoveredId={hoveredId}
                onSelect={setSelectedId}
                onBoundsChange={setBounds}
              />
            )}
          </div>

          {/* Bascule mobile liste / carte */}
          <button
            type="button"
            onClick={() => setMobileView((v) => (v === "map" ? "list" : "map"))}
            className="absolute bottom-4 left-1/2 z-[500] inline-flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-[#0F172A] px-5 text-sm font-bold text-white shadow-xl md:hidden"
          >
            {mobileView === "map" ? (
              <>
                <List className="h-4 w-4" /> Liste ({listed.length})
              </>
            ) : (
              <>
                <MapIcon className="h-4 w-4" /> Carte
              </>
            )}
          </button>
        </div>
      </div>
    </AppShell>
  );
}

function MapListItem({
  property,
  agencyName,
  verified,
  selected,
  registerRef,
  onHover,
  onSelect,
}: {
  property: Property;
  agencyName?: string;
  verified: boolean;
  selected: boolean;
  registerRef: (el: HTMLElement | null) => void;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
}) {
  return (
    <article
      ref={registerRef}
      onMouseEnter={() => onHover(property.id)}
      onMouseLeave={() => onHover(null)}
      className={`group flex gap-3 rounded-2xl border bg-white p-2.5 transition ${
        selected
          ? "border-[#1E3A5F] shadow-[0_0_0_1px_#1E3A5F,0_8px_24px_rgba(15,30,58,0.12)]"
          : "border-slate-200/80 hover:border-slate-300 hover:shadow-md"
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(property.id)}
        className="relative h-24 w-28 shrink-0 overflow-hidden rounded-xl bg-slate-100"
        aria-label={`Localiser ${property.title} sur la carte`}
      >
        <img
          src={firstPropertyImage(property.images)}
          alt=""
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        {property.isSponsored && (
          <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-md bg-[#F59E0B] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
            <Sparkles className="h-2.5 w-2.5" /> Sponsorisé
          </span>
        )}
      </button>
      <div className="flex min-w-0 flex-1 flex-col">
        <button type="button" onClick={() => onSelect(property.id)} className="text-left">
          <p className="text-sm font-extrabold tabular-nums text-[#0F172A]">
            {formatPrice(property.price, property.pricePeriod, property.currency)}
          </p>
          <p className="mt-0.5 line-clamp-1 text-xs font-semibold text-[#0F172A]">{property.title}</p>
          <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
            {formatPlace(property.neighborhood, property.city)}
            {property.surfaceM2 > 0 && ` · ${property.surfaceM2} m²`}
            {property.bedrooms > 0 && ` · ${property.bedrooms} ch.`}
          </p>
        </button>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
          <span className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-[#1E3A5F]">
            <span className="truncate">{agencyName}</span>
            {verified && <VerifiedBadge size="sm" />}
          </span>
          <Link prefetch={false}
            href={`/biens/${property.id}`}
            className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold text-[#1E3A5F] hover:bg-[#F1F5F9]"
          >
            Voir →
          </Link>
        </div>
      </div>
    </article>
  );
}
