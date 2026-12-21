"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Clock,
  MapPin,
  Star,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PropertyCard } from "@/components/properties/PropertyCard";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { WhatsAppButton } from "@/components/ui/WhatsAppIcon";
import { useActuHome } from "@/context/ActuHomeContext";
import { formatPlace } from "@/lib/media-placeholders";
import { formatRelativeDate } from "@/lib/whatsapp";
import type { Agency, AgencyReview, Property } from "@/types/actuhome";

/**
 * Profil public d'un annonceur. Les données lues côté serveur (initial*) permettent un HTML complet
 * dès le premier affichage ; elles sont remplacées par les données du site une fois chargées.
 */
export function AgencyProfileClient({
  initialAgency,
  initialProperties,
  initialReviews,
}: {
  initialAgency?: Agency;
  initialProperties?: Property[];
  initialReviews?: AgencyReview[];
}) {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { data, isLoading, openWhatsAppForAgency } = useActuHome();
  const agency = useMemo(
    () =>
      data
        ? data.agencies.find((a) => a.slug === params.slug || a.id === initialAgency?.id)
        : initialAgency,
    [data, initialAgency, params.slug]
  );

  useEffect(() => {
    if (agency && agency.slug !== params.slug) {
      router.replace(`/agences/${agency.slug}`);
    }
  }, [agency, params.slug, router]);

  const properties = useMemo(() => {
    if (!data) return initialProperties ?? [];
    if (!agency) return [];
    return data.properties.filter(
      (p) => p.agencyId === agency.id && p.status === "active"
    );
  }, [data, agency, initialProperties]);

  const reviews = useMemo(() => {
    if (!data) return initialReviews ?? [];
    if (!agency) return [];
    return data.reviews.filter((r) => r.agencyId === agency.id);
  }, [data, agency, initialReviews]);

  if (isLoading && !agency) {
    return (
      <AppShell>
        <div className="max-w-5xl mx-auto px-4 pt-6 space-y-4">
          <div className="h-56 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="h-64 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      </AppShell>
    );
  }

  if (!agency) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto px-4 pt-16 text-center space-y-4">
          <h1 className="text-xl font-bold text-[#0F172A]">
            Profil vendeur introuvable
          </h1>
          <Link prefetch={false}
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A5F] text-white text-sm font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour à l&apos;accueil
          </Link>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 space-y-6">
        <Link prefetch={false}
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A5F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour au fil
        </Link>

        {/* En-tête Agence / Vendeur */}
        <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-2xs">
          <div className="h-36 sm:h-48 relative bg-[#0F1E3A] overflow-hidden">
            {agency.coverUrl ? (
              <img
                loading="lazy"
                src={agency.coverUrl}
                alt={agency.name}
                decoding="async"
                className="w-full h-full object-cover"
              />
            ) : null}
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
          </div>

          <div className="p-5 sm:p-6 -mt-12 relative z-10 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <img
                  loading="lazy"
                  decoding="async"
                  src={agency.logoUrl}
                  alt={agency.name}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover border-4 border-white shadow-md bg-white"
                />
                <div className="pb-1">
                  <div className="flex items-center gap-1.5">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                      {agency.name}
                    </h1>
                    {agency.isVerified && <VerifiedBadge size="lg" />}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#1E3A5F]" />
                      {formatPlace(agency.neighborhood, agency.city)}
                    </span>
                    <span>•</span>
                    <span>
                      {agency.accountType === "agency"
                        ? "Agence certifiée"
                        : "Vendeur particulier"}
                    </span>
                  </div>
                </div>
              </div>

              <WhatsAppButton
                label="Contacter sur WhatsApp"
                onClick={() => openWhatsAppForAgency(agency)}
              />
            </div>

            <p className="text-sm text-[#0F172A]/85 leading-relaxed max-w-3xl">
              {agency.bio}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80 text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5 tabular-nums">
                <Star className="w-4 h-4 fill-[#F59E0B] text-[#F59E0B]" />
                {reviews.length > 0
                  ? `${agency.reactivityScore.toFixed(1)}/5 fiabilité (${reviews.length} avis)`
                  : "Nouveau profil · pas encore d’avis"}
              </div>
              <div className="px-3.5 py-2 rounded-xl bg-[#F8FAFC] border border-slate-200/80 text-xs font-bold text-[#0F172A] inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#1E3A5F]" />
                Répond en {agency.responseTimeLabel}
              </div>
              {agency.isVerified && (
                <div className="px-3.5 py-2 rounded-xl bg-[#1877F2]/10 border border-[#1877F2]/25 text-xs font-bold text-[#1877F2] inline-flex items-center gap-1.5">
                  <VerifiedBadge size="sm" />
                  Identité & documents vérifiés
                </div>
              )}
            </div>

            {(agency.specialties?.length ||
              agency.serviceAreas?.length ||
              agency.availabilityDays?.length) && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                {agency.specialties?.map((specialty) => (
                  <span
                    key={`specialty-${specialty}`}
                    className="rounded-full bg-[#1E3A5F]/8 px-3 py-1.5 text-xs font-semibold text-[#1E3A5F]"
                  >
                    {specialty}
                  </span>
                ))}
                {agency.serviceAreas?.map((area) => (
                  <span
                    key={`area-${area}`}
                    className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600"
                  >
                    {area}
                  </span>
                ))}
                {agency.availabilityDays?.length ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366]/10 px-3 py-1.5 text-xs font-semibold text-[#168447]">
                    <Clock className="h-3.5 w-3.5" />
                    {agency.availabilityDays.join("–")} · {agency.availabilityFrom}–{agency.availabilityTo}
                  </span>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {/* Grille des biens publiés */}
        <section className="space-y-4">
          <h2 className="text-lg font-extrabold text-[#0F172A] tabular-nums">
            Biens disponibles ({properties.length})
          </h2>

          {properties.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-[#64748B]">
              Aucun bien actif actuellement.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {properties.map((prop) => (
                <PropertyCard key={prop.id} property={prop} />
              ))}
            </div>
          )}
        </section>

        {/* Avis clients non vérifiés */}
        {reviews.length > 0 && (
          <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Avis clients · contacts non vérifiés ({reviews.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {reviews.map((rev) => (
                <ReviewCard key={rev.id} review={rev} />
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

function ReviewCard({ review }: { review: AgencyReview }) {
  const { updateReview, deleteReview } = useActuHome();
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(review.rating);
  const [comment, setComment] = useState(review.comment);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!comment.trim()) return;
    setBusy(true);
    const ok = await updateReview(review.id, { rating, comment: comment.trim() });
    setBusy(false);
    if (ok) setEditing(false);
  };

  const remove = async () => {
    if (!window.confirm("Supprimer définitivement votre avis ?")) return;
    setBusy(true);
    await deleteReview(review.id);
    setBusy(false);
  };

  return (
    <div
      className={`p-3.5 rounded-2xl border space-y-1.5 ${
        review.isMine ? "bg-[#1E3A5F]/[0.04] border-[#1E3A5F]/20" : "bg-[#F8FAFC] border-slate-200/60"
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="min-w-0 truncate font-bold text-[#0F172A]">
          {review.authorName}
          {review.isMine && (
            <span className="ml-1.5 rounded-full bg-[#1E3A5F] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
              Votre avis
            </span>
          )}
        </span>
        {editing ? (
          <span className="flex shrink-0 items-center" role="radiogroup" aria-label="Note">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} étoile${n > 1 ? "s" : ""}`}
                onClick={() => setRating(n)}
                className={`px-0.5 text-base leading-none ${n <= rating ? "text-[#F59E0B]" : "text-slate-300"}`}
              >
                ★
              </button>
            ))}
          </span>
        ) : (
          <span className="shrink-0 text-[#F59E0B] font-bold tabular-nums">★ {review.rating}/5</span>
        )}
      </div>
      {editing ? (
        <textarea
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          maxLength={1500}
          rows={3}
          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs focus:border-[#1E3A5F] focus:outline-none"
        />
      ) : (
        <p className="text-xs text-[#64748B] leading-relaxed">{review.comment}</p>
      )}
      <div className="flex items-center justify-between gap-2 text-[10px] text-[#64748B]">
        <span>
          {formatRelativeDate(review.createdAt)}
          {review.updatedAt ? " · modifié" : ""}
        </span>
        {review.isMine && (
          <span className="flex items-center gap-1">
            {editing ? (
              <>
                <button type="button" onClick={() => setEditing(false)} className="rounded-lg px-2 py-1 font-bold hover:bg-slate-100">
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={busy || !comment.trim()}
                  onClick={() => void save()}
                  className="rounded-lg bg-[#1E3A5F] px-2.5 py-1 font-bold text-white disabled:opacity-60"
                >
                  Enregistrer
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => setEditing(true)} className="rounded-lg px-2 py-1 font-bold text-[#1E3A5F] hover:bg-slate-100">
                  Modifier
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void remove()}
                  className="rounded-lg px-2 py-1 font-bold text-rose-700 hover:bg-rose-50"
                >
                  Supprimer
                </button>
              </>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
