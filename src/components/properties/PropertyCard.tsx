"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bath,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Heart,
  MapPin,
  Maximize2,
  Scale,
  Share2,
  Sparkles,
} from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { PROPERTY_PLACEHOLDER, formatPlace } from "@/lib/media-placeholders";
import { WhatsAppButton } from "@/components/ui/WhatsAppIcon";
import { formatPrice, formatRelativeDate } from "@/lib/whatsapp";
import { propertyHeadline } from "@/lib/seo/text";
import { Agency, Property } from "@/types/actuhome";
import { toggleCompare, useLocalList } from "@/lib/local-lists";

interface PropertyCardProps {
  property: Property;
  showSponsoredBadge?: boolean;
  trackSponsoredImpression?: boolean;
  /** Première carte visible : photo chargée tout de suite, en priorité (élément le plus grand de la page). */
  priority?: boolean;
  /** Annonceur fourni par le serveur, utilisé tant que les données du site ne sont pas chargées. */
  agencyFallback?: Agency;
}

const TRANSACTION_LABELS: Record<Property["transactionType"], string> = {
  vente: "Vente",
  location: "Location",
  colocation: "Colocation",
  terrain: "Terrain",
};

export function PropertyCard({
  property,
  showSponsoredBadge = true,
  trackSponsoredImpression = false,
  priority = false,
  agencyFallback,
}: PropertyCardProps) {
  const {
    data,
    getAgencyById,
    openWhatsAppForProperty,
    toggleFavorite,
    trackDetailClick,
    trackAdImpression,
    showToast,
  } = useActuHome();

  const [slideIndex, setSlideIndex] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [heartPop, setHeartPop] = useState(false);
  const compareIds = useLocalList("compare");
  const inCompare = compareIds.includes(property.id);
  const touchStartX = useRef<number | null>(null);
  const articleRef = useRef<HTMLElement>(null);
  const trackedImpressionFor = useRef<string | null>(null);
  const agency = getAgencyById(property.agencyId) ?? agencyFallback;
  const isFavorite = data?.favorites.includes(property.id) ?? false;
  const images = property.images.length > 0 ? property.images : [PROPERTY_PLACEHOLDER];

  useEffect(() => {
    if (
      !trackSponsoredImpression ||
      !property.isSponsored ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }
    const article = articleRef.current;
    if (!article) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (
          entries.some(
            (entry) => entry.isIntersecting && entry.intersectionRatio >= 0.5
          ) &&
          trackedImpressionFor.current !== property.id
        ) {
          trackedImpressionFor.current = property.id;
          trackAdImpression({ propertyId: property.id });
          observer.disconnect();
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(article);
    return () => observer.disconnect();
  }, [
    property.id,
    property.isSponsored,
    trackAdImpression,
    trackSponsoredImpression,
  ]);

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/biens/${property.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: property.title,
          text: `${formatPrice(property.price, property.pricePeriod, property.currency)} — ${formatPlace(property.neighborhood, property.city)}`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast("Lien de l'annonce copié !", "info");
      }
    } catch {
      // user cancelled share
    }
  };

  return (
    <article
      ref={articleRef}
      className="lift ah-property-card bg-white rounded-[1.4rem] border overflow-hidden"
    >
      {/* 1. En-tête : Avatar agence/vendeur + Nom + Badge Bleu + Sponsorisé + Date */}
      <div className="px-4 py-3 flex items-center justify-between gap-2">
        {agency ? (
          <Link prefetch={false}
            href={`/agences/${agency.slug}`}
            className="flex items-center gap-2.5 min-w-0 group"
          >
            <img
              loading="lazy"
              decoding="async"
              src={agency.logoUrl}
              alt={agency.name}
              className="w-10 h-10 rounded-full object-cover ring-1 ring-[#E7E1D8] ring-offset-2 ring-offset-white shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="text-sm font-bold text-[#0F172A] truncate group-hover:text-[#1E3A5F]">
                  {agency.name}
                </span>
                {agency.isVerified && <VerifiedBadge size="sm" />}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-[#64748B]">
                {/* Date relative : peut différer de quelques minutes entre la page préparée par le serveur et le téléphone. */}
                <span suppressHydrationWarning>{formatRelativeDate(property.createdAt)}</span>
                <span>•</span>
                <span className="truncate">{agency.city}</span>
              </div>
            </div>
          </Link>
        ) : (
          <div className="text-sm font-semibold text-[#64748B]">Annonceur ActuHome</div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          {showSponsoredBadge && property.isSponsored && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/12 text-[#B45309] border border-[#F59E0B]/30 text-[11px] font-bold">
              <Sparkles className="w-3 h-3 text-[#F59E0B]" />
              Sponsorisé
            </span>
          )}
          <span className="text-[10px] font-bold tracking-wide text-[#8A8F98] border border-[#ECE6DD] px-2 py-0.5 rounded-full tabular-nums">
            #{property.refCode}
          </span>
          <button
            type="button"
            onClick={() => {
              if (!toggleCompare(property.id)) {
                showToast("Le comparateur contient déjà 3 biens.", "warning");
              }
            }}
            aria-pressed={inCompare}
            aria-label={inCompare ? "Retirer du comparateur" : "Ajouter au comparateur"}
            title={inCompare ? "Retirer du comparateur" : "Comparer"}
            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-all ${
              inCompare
                ? "border-[#1E3A5F] bg-[#1E3A5F] text-white"
                : "border-slate-200 bg-white text-[#64748B] hover:border-[#1E3A5F]/40 hover:text-[#1E3A5F]"
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 2. Média : Grand Carrousel Photo HD + Badge Vente/Location */}
      <div
        className="relative aspect-[4/3] sm:aspect-[16/10] bg-slate-100 group overflow-hidden"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null || images.length < 2) return;
          const delta = (e.changedTouches[0]?.clientX ?? 0) - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(delta) < 40) return;
          setLoaded(false);
          setSlideIndex((i) =>
            delta < 0 ? (i === images.length - 1 ? 0 : i + 1) : i === 0 ? images.length - 1 : i - 1
          );
        }}
      >
        <Link prefetch={false}
          href={`/biens/${property.id}`}
          onClick={() => trackDetailClick(property.id)}
          className="block w-full h-full"
        >
          <img
            loading={priority && slideIndex === 0 ? "eager" : "lazy"}
            fetchPriority={priority && slideIndex === 0 ? "high" : "auto"}
            decoding="async"
            key={images[slideIndex]}
            src={images[slideIndex]}
            alt={`${propertyHeadline(property)}${images.length > 1 ? ` – photo ${slideIndex + 1}` : ""}`}
            ref={(el) => {
              if (el?.complete && el.naturalWidth > 0) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
            onError={(e) => {
              setLoaded(true);
              if (!e.currentTarget.src.endsWith(PROPERTY_PLACEHOLDER)) e.currentTarget.src = PROPERTY_PLACEHOLDER;
            }}
            className={`w-full h-full object-cover transition-[transform,opacity] duration-700 ease-out group-hover:scale-[1.04] ${
              loaded || (priority && slideIndex === 0) ? "opacity-100" : "opacity-0"
            }`}
          />
          {/* Première photo du fil : affichée dès son arrivée, sans fondu (élément principal de la page). */}
          {!loaded && !(priority && slideIndex === 0) && <span className="absolute inset-0 skeleton" aria-hidden="true" />}
          <span className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0F1E3A]/45 via-[#0F1E3A]/10 to-transparent" />
        </Link>

        {/* Top Badges */}
        <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
          <span className="px-3 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-[0.14em] bg-white/92 backdrop-blur-sm text-[#0F1E3A] shadow-sm">
            {TRANSACTION_LABELS[property.transactionType]}
          </span>
          {property.videoUrl && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-black/65 backdrop-blur-sm text-white">
              <Film className="w-3.5 h-3.5" />
              Vidéo
            </span>
          )}
        </div>

        {/* Photo counter */}
        {images.length > 1 && (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-black/60 text-white tabular-nums pointer-events-none">
            {slideIndex + 1}/{images.length}
          </span>
        )}

        {/* Carousel Controls */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setLoaded(false);
                setSlideIndex((i) => (i === 0 ? images.length - 1 : i - 1));
              }}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#0F172A] shadow-md flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Photo précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setLoaded(false);
                setSlideIndex((i) => (i === images.length - 1 ? 0 : i + 1));
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 hover:bg-white text-[#0F172A] shadow-md flex items-center justify-center sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
              aria-label="Photo suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5">
              {images.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    if (idx !== slideIndex) setLoaded(false);
                    setSlideIndex(idx);
                  }}
                  aria-label={`Image ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                    idx === slideIndex ? "w-5 bg-white" : "w-1.5 bg-white/55"
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {/* 3. Corps : Prix en gras, titre, localisation, icônes synthétiques, intérêt */}
      <div className="p-4 space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <Link prefetch={false}
            href={`/biens/${property.id}`}
            onClick={() => trackDetailClick(property.id)}
            className="ah-price text-[1.6rem] leading-none sm:text-[1.75rem] text-[#0F1E3A] hover:text-[#1E3A5F]"
          >
            {formatPrice(property.price, property.pricePeriod, property.currency)}
          </Link>
          <span className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#9A7A3A]">
            {property.propertyType}
          </span>
        </div>

        <Link prefetch={false}
          href={`/biens/${property.id}`}
          onClick={() => trackDetailClick(property.id)}
          className="block text-[15px] font-semibold text-[#1F2937] hover:text-[#1E3A5F] leading-snug"
        >
          {property.title}
        </Link>

        <div className="flex items-center gap-1.5 text-sm text-[#64748B]">
          <MapPin className="w-4 h-4 text-[#C5A059] shrink-0" />
          <span className="truncate">
            {formatPlace(property.neighborhood, property.city)}
          </span>
        </div>

        {agency?.availabilityDays && agency.availabilityDays.length > 0 && (
          <div className="inline-flex items-center gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-[#64748B]">
            <Clock className="h-3.5 w-3.5 text-[#1E3A5F]" />
            <span>
              {agency.availabilityDays.join("–")} · {agency.availabilityFrom}–{agency.availabilityTo}
            </span>
          </div>
        )}

        {/* Caractéristiques synthétiques */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs sm:text-[13px] font-semibold text-[#334155]">
          {property.surfaceM2 > 0 && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Maximize2 className="w-4 h-4 text-[#B08A4A]" />
              {property.surfaceM2} m²
            </span>
          )}
          {property.bedrooms > 0 && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <BedDouble className="w-4 h-4 text-[#B08A4A]" />
              {property.bedrooms} ch.
            </span>
          )}
          {property.bathrooms > 0 && (
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Bath className="w-4 h-4 text-[#B08A4A]" />
              {property.bathrooms} sdb
            </span>
          )}
        </div>

        {/* Indicateur discret d'intérêt */}
        <p className="text-xs text-[#64748B] tabular-nums">
          {property.whatsappClicksCount > 0
            ? `${property.whatsappClicksCount} ${
                property.whatsappClicksCount > 1 ? "personnes ont" : "personne a"
              } cliqué sur WhatsApp`
            : "Soyez le premier à contacter sur WhatsApp"}
        </p>

        {/* 4. Pied de carte : Favori (cœur), Partager, CTA WhatsApp */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setHeartPop(true);
                window.setTimeout(() => setHeartPop(false), 450);
                void toggleFavorite(property.id);
              }}
              aria-label={isFavorite ? "Retirer des favoris" : "Ajouter aux favoris"}
              className={`inline-flex items-center gap-1.5 h-10 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isFavorite
                  ? "border-rose-200 bg-rose-50 text-rose-600"
                  : "border-slate-200 bg-white text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50"
              }`}
            >
              <Heart
                className={`w-4 h-4 ${heartPop ? "animate-heart-beat" : ""} ${
                  isFavorite ? "fill-rose-500 text-rose-500" : ""
                }`}
              />
              <span className="tabular-nums">{property.favoritesCount}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Partager l'annonce"
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border border-slate-200 bg-white text-[#64748B] hover:text-[#0F172A] hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
            </button>
          </div>

          <WhatsAppButton
            label="Discuter sur WhatsApp"
            onClick={() => openWhatsAppForProperty(property, "feed")}
            className="flex-1 sm:flex-initial"
          />
        </div>
      </div>
    </article>
  );
}
