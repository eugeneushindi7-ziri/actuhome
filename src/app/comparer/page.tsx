"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, Plus, Scale, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { WhatsAppButton } from "@/components/ui/WhatsAppIcon";
import { useActuHome } from "@/context/ActuHomeContext";
import { LIST_LIMITS, clearCompare, removeFromCompare, useLocalList } from "@/lib/local-lists";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";
import { formatPrice } from "@/lib/whatsapp";
import type { Property } from "@/types/actuhome";

const TRANSACTION: Record<Property["transactionType"], string> = {
  vente: "Vente",
  location: "Location",
  colocation: "Colocation",
  terrain: "Terrain",
};
const TYPE: Record<Property["propertyType"], string> = {
  maison: "Maison / Villa",
  appartement: "Appartement",
  studio: "Studio",
  bureau: "Bureau",
  terrain: "Terrain",
};

type Row = {
  label: string;
  value: (p: Property) => React.ReactNode;
  /** Valeur numérique : la meilleure est mise en avant. */
  score?: (p: Property) => number;
};

export default function ComparePage() {
  const { data, isLoading, getAgencyById, openWhatsAppForProperty } = useActuHome();
  const ids = useLocalList("compare");
  const properties = useMemo(
    () => ids.map((id) => data?.properties.find((p) => p.id === id)).filter((p): p is Property => Boolean(p)),
    [ids, data?.properties]
  );

  const rows: Row[] = [
    { label: "Prix", value: (p) => <span className="font-extrabold text-[#1E3A5F]">{formatPrice(p.price, p.pricePeriod, p.currency)}</span> },
    { label: "Transaction", value: (p) => TRANSACTION[p.transactionType] },
    { label: "Type de bien", value: (p) => TYPE[p.propertyType] },
    { label: "Surface", value: (p) => (p.surfaceM2 > 0 ? `${p.surfaceM2} m²` : "—"), score: (p) => p.surfaceM2 },
    { label: "Pièces", value: (p) => p.rooms, score: (p) => p.rooms },
    { label: "Chambres", value: (p) => p.bedrooms, score: (p) => p.bedrooms },
    { label: "Salles de bains", value: (p) => p.bathrooms, score: (p) => p.bathrooms },
    { label: "Emplacement", value: (p) => formatPlace(p.neighborhood, p.city) },
    {
      label: "Équipements",
      value: (p) =>
        p.features.length ? (
          <span className="flex flex-wrap gap-1">
            {p.features.slice(0, 8).map((f) => (
              <span key={f} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-[#475569]">
                {f}
              </span>
            ))}
          </span>
        ) : (
          "—"
        ),
      score: (p) => p.features.length,
    },
    { label: "Vidéo de visite", value: (p) => (p.videoUrl ? "Oui" : "Non"), score: (p) => (p.videoUrl ? 1 : 0) },
    {
      label: "Vendeur",
      value: (p) => {
        const agency = getAgencyById(p.agencyId);
        return agency ? (
          <span className="inline-flex items-center gap-1">
            {agency.name}
            {agency.isVerified && <VerifiedBadge size="sm" />}
          </span>
        ) : (
          "—"
        );
      },
    },
  ];

  const best = (row: Row) => {
    if (!row.score || properties.length < 2) return null;
    const scores = properties.map(row.score);
    const max = Math.max(...scores);
    return max > 0 && scores.filter((s) => s === max).length < scores.length ? max : null;
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-6xl space-y-5 px-3 pb-10 pt-5 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-3 animate-fade-up">
          <div>
            <Link prefetch={false} href="/" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F] hover:underline">
              <ArrowLeft className="h-4 w-4" /> Retour aux annonces
            </Link>
            <h1 className="mt-2 flex items-center gap-2 text-2xl font-extrabold text-[#0F172A]">
              <Scale className="h-6 w-6 text-[#C5A059]" /> Comparateur
            </h1>
            <p className="text-sm text-[#64748B]">
              Jusqu&apos;à {LIST_LIMITS.compare} biens côte à côte. Les meilleures valeurs sont surlignées.
            </p>
          </div>
          {properties.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-[#64748B] hover:text-rose-700"
            >
              <Trash2 className="h-4 w-4" /> Tout retirer
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="skeleton h-96 rounded-3xl" />
        ) : properties.length === 0 ? (
          <div className="animate-fade-up rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#1E3A5F]/10 text-[#1E3A5F]">
              <Scale className="h-7 w-7" />
            </span>
            <h2 className="mt-4 text-lg font-extrabold text-[#0F172A]">Aucun bien à comparer</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-[#64748B]">
              Ouvrez une annonce et appuyez sur « Comparer » pour l&apos;ajouter ici.
            </p>
            <Link prefetch={false} href="/" className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[#1E3A5F] px-5 text-sm font-bold text-white">
              Parcourir les annonces
            </Link>
          </div>
        ) : (
          <div className="no-scrollbar -mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
            <table className="w-full min-w-[640px] table-fixed border-separate border-spacing-0 overflow-hidden rounded-3xl border border-slate-200 bg-white text-sm shadow-sm animate-fade-up">
              <colgroup>
                <col className="w-32 sm:w-40" />
                {properties.map((p) => (
                  <col key={p.id} />
                ))}
                {properties.length < LIST_LIMITS.compare && <col />}
              </colgroup>
              <thead>
                <tr>
                  <th className="border-b border-slate-100 bg-[#F8FAFC]" />
                  {properties.map((p) => (
                    <th key={p.id} className="border-b border-l border-slate-100 p-3 text-left align-top font-normal">
                      <div className="relative overflow-hidden rounded-2xl">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={firstPropertyImage(p.images)} alt="" className="aspect-[4/3] w-full object-cover transition-transform duration-500 hover:scale-105" />
                        <button
                          type="button"
                          onClick={() => removeFromCompare(p.id)}
                          aria-label={`Retirer ${p.title} du comparateur`}
                          className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 text-[#0F172A] shadow"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <Link prefetch={false} href={`/biens/${p.id}`} className="mt-2 line-clamp-2 block text-sm font-bold text-[#0F172A] hover:text-[#1E3A5F]">
                        {p.title}
                      </Link>
                    </th>
                  ))}
                  {properties.length < LIST_LIMITS.compare && (
                    <th className="border-b border-l border-slate-100 p-3 align-middle">
                      <Link
                        prefetch={false}
                        href="/"
                        className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 text-xs font-bold text-[#64748B] hover:border-[#1E3A5F]/40 hover:text-[#1E3A5F]"
                      >
                        <Plus className="h-5 w-5" /> Ajouter un bien
                      </Link>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const top = best(row);
                  return (
                    <tr key={row.label} className="group">
                      <th scope="row" className="border-b border-slate-100 bg-[#F8FAFC] px-3 py-3 text-left text-xs font-bold text-[#64748B]">
                        {row.label}
                      </th>
                      {properties.map((p) => {
                        const highlighted = top !== null && row.score?.(p) === top;
                        return (
                          <td
                            key={p.id}
                            className={`border-b border-l border-slate-100 px-3 py-3 align-top text-[#0F172A] transition-colors ${
                              highlighted ? "bg-emerald-50 font-bold text-emerald-800" : "group-hover:bg-slate-50/60"
                            }`}
                          >
                            {row.value(p)}
                          </td>
                        );
                      })}
                      {properties.length < LIST_LIMITS.compare && <td className="border-b border-l border-slate-100" />}
                    </tr>
                  );
                })}
                <tr>
                  <th className="bg-[#F8FAFC]" />
                  {properties.map((p) => (
                    <td key={p.id} className="border-l border-slate-100 p-3">
                      <WhatsAppButton label="WhatsApp" onClick={() => openWhatsAppForProperty(p, "detail")} className="w-full" />
                    </td>
                  ))}
                  {properties.length < LIST_LIMITS.compare && <td className="border-l border-slate-100" />}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
