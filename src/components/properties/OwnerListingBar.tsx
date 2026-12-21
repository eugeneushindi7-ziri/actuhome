"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, Loader2, Pencil, Sparkles, Trash2 } from "lucide-react";
import { EditPropertyModal } from "@/components/properties/EditPropertyModal";
import { useActuHome } from "@/context/ActuHomeContext";
import type { Property } from "@/types/actuhome";

/** Barre de gestion affichée au propriétaire sur la fiche de son annonce. */
export function OwnerListingBar({ property }: { property: Property }) {
  const router = useRouter();
  const { updatePropertyStatus, deleteProperty } = useActuHome();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const suspended = property.status === "suspended";

  const remove = async () => {
    setBusy(true);
    const ok = await deleteProperty(property.id);
    setBusy(false);
    if (ok) router.push("/vendeur");
  };

  return (
    <>
      <div className="animate-fade-up flex flex-col gap-3 rounded-2xl border border-[#1E3A5F]/15 bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-extrabold text-[#0F172A]">Votre annonce</p>
          <p className="text-xs text-[#64748B]">
            {suspended
              ? "Suspendue par la modération : contactez le support."
              : `${property.viewsCount} vues · ${property.whatsappClicksCount} contacts WhatsApp · ${property.favoritesCount} favoris`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!suspended && (
            <>
              <select
                value={property.status}
                onChange={(e) => void updatePropertyStatus(property.id, e.target.value as Property["status"])}
                aria-label="Statut de l'annonce"
                className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-xs font-bold text-[#0F172A]"
              >
                <option value="active">En ligne</option>
                <option value="sold">Vendue</option>
                <option value="rented">Louée</option>
              </select>
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#1E3A5F] px-3 text-xs font-bold text-white hover:bg-[#162C49]"
              >
                <Pencil className="h-3.5 w-3.5" /> Modifier
              </button>
              {property.status === "active" && (
                <Link
                  prefetch={false}
                  href="/vendeur?tab=listings"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#F59E0B] px-3 text-xs font-bold text-white hover:bg-[#D97706]"
                >
                  <Sparkles className="h-3.5 w-3.5" /> {property.isSponsored ? "Prolonger" : "Booster"}
                </Link>
              )}
            </>
          )}
          <Link
            prefetch={false}
            href="/vendeur"
            aria-label="Tableau de bord"
            title="Tableau de bord"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#1E3A5F] hover:bg-slate-50"
          >
            <BarChart3 className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            aria-label="Supprimer l'annonce"
            title="Supprimer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-white text-rose-700 hover:bg-rose-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {editing && <EditPropertyModal property={property} onClose={() => setEditing(false)} />}

      {confirmDelete && (
        <div
          className="modal-backdrop fixed inset-0 z-[80] flex items-center justify-center bg-slate-900/50 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="owner-delete-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl">
            <h2 id="owner-delete-title" className="text-base font-extrabold text-[#0F172A]">
              Supprimer cette annonce ?
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              « {property.title} » sera retirée définitivement, avec ses photos et ses statistiques.
            </p>
            {property.isSponsored && (
              <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                Le boost en cours sera perdu et n&apos;est pas remboursé.
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(false)} className="h-10 rounded-xl px-4 text-sm font-semibold text-[#64748B] hover:bg-slate-50">
                Annuler
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void remove()}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
