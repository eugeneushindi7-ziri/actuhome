"use client";

import React from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { PropertyFilters, PropertyType, TransactionType } from "@/types/actuhome";
import { DRC_CURRENCIES } from "@/lib/rdc";

interface FiltersPanelProps {
  filters: PropertyFilters;
  onChange: (next: PropertyFilters) => void;
  onReset: () => void;
  availableCities: string[];
  resultsCount: number;
  onCloseMobile?: () => void;
}

const TRANSACTION_OPTIONS: { value: TransactionType | "all"; label: string }[] = [
  { value: "all", label: "Tout" },
  { value: "vente", label: "Vente" },
  { value: "location", label: "Location" },
  { value: "colocation", label: "Colocation" },
  { value: "terrain", label: "Terrain" },
];

const PROPERTY_TYPE_OPTIONS: { value: PropertyType | "all"; label: string }[] = [
  { value: "all", label: "Tous types" },
  { value: "maison", label: "Maison / Villa" },
  { value: "appartement", label: "Appartement" },
  { value: "studio", label: "Studio" },
  { value: "bureau", label: "Bureau" },
  { value: "terrain", label: "Terrain" },
];

export function FiltersPanel({
  filters,
  onChange,
  onReset,
  availableCities,
  resultsCount,
  onCloseMobile,
}: FiltersPanelProps) {
  const update = <K extends keyof PropertyFilters>(
    key: K,
    value: PropertyFilters[K]
  ) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-5 shadow-2xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="w-4 h-4 text-[#1E3A5F]" />
          <h2 className="text-sm font-bold text-[#0F172A]">Filtres avancés</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            className="text-xs font-semibold text-[#64748B] hover:text-[#1E3A5F] inline-flex items-center gap-1 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Réinitialiser
          </button>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="p-1 rounded-lg hover:bg-slate-100 text-[#64748B]"
              aria-label="Fermer les filtres"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Interrupteur Agences Vérifiées (Badge Bleu) */}
      <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/80 cursor-pointer">
        <div className="flex items-center gap-2 min-w-0">
          <VerifiedBadge size="md" />
          <div className="text-xs font-semibold text-[#0F172A] leading-tight">
            Uniquement les agences vérifiées
          </div>
        </div>
        <input
          type="checkbox"
          checked={filters.verifiedOnly}
          onChange={(e) => update("verifiedOnly", e.target.checked)}
          className="w-4 h-4 accent-[#1877F2] rounded cursor-pointer shrink-0"
        />
      </label>

      {/* Type de transaction */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Transaction
        </label>
        <div className="flex flex-wrap gap-1.5">
          {TRANSACTION_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => update("transactionType", opt.value)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                filters.transactionType === opt.value
                  ? "bg-[#1E3A5F] text-white"
                  : "bg-[#F8FAFC] text-[#64748B] hover:text-[#0F172A] border border-slate-200"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Type de bien */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Type de bien
        </label>
        <select
          value={filters.propertyType}
          onChange={(e) =>
            update("propertyType", e.target.value as PropertyType | "all")
          }
          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1E3A5F]"
        >
          {PROPERTY_TYPE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {/* Ville */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Ville / Zone
        </label>
        <select
          value={filters.city}
          onChange={(e) => update("city", e.target.value)}
          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm font-medium text-[#0F172A] focus:outline-none focus:border-[#1E3A5F]"
        >
          <option value="all">Toutes les villes</option>
          {availableCities.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Budget min / max */}
      <div className="space-y-2">
        <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Devise du budget
        </label>
        <select
          value={filters.currency}
          onChange={(e) =>
            update("currency", e.target.value as PropertyFilters["currency"])
          }
          className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-sm font-medium text-[#0F172A]"
        >
          {DRC_CURRENCIES.map((currency) => (
            <option key={currency.code} value={currency.code}>
              {currency.label}
            </option>
          ))}
        </select>
        <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
          Budget ({filters.currency})
        </label>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={filters.minPrice}
            onChange={(e) => update("minPrice", e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium tabular-nums focus:outline-none focus:border-[#1E3A5F]"
          />
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={filters.maxPrice}
            onChange={(e) => update("maxPrice", e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium tabular-nums focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
      </div>

      {/* Surface min & Pièces min */}
      <div className="grid grid-cols-2 gap-2">
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Surface min (m²)
          </label>
          <input
            type="number"
            min={0}
            placeholder="Ex. 60"
            value={filters.minSurface}
            onChange={(e) => update("minSurface", e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium tabular-nums focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Pièces min
          </label>
          <input
            type="number"
            min={1}
            placeholder="Ex. 2"
            value={filters.minRooms}
            onChange={(e) => update("minRooms", e.target.value)}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-[#F8FAFC] text-xs font-medium tabular-nums focus:outline-none focus:border-[#1E3A5F]"
          />
        </div>
      </div>

      {onCloseMobile ? (
        <button
          type="button"
          onClick={onCloseMobile}
          className="w-full h-11 rounded-xl bg-[#1E3A5F] text-white text-sm font-bold cursor-pointer"
        >
          Voir {resultsCount} {resultsCount > 1 ? "biens" : "bien"}
        </button>
      ) : (
        <div className="pt-1 text-xs font-medium text-[#64748B] tabular-nums">
          {resultsCount} {resultsCount > 1 ? "annonces correspondent" : "annonce correspond"}
        </div>
      )}
    </div>
  );
}
