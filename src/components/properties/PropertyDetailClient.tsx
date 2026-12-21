"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bath,
  BedDouble,
  CheckCircle2,
  Clock,
  Eye,
  Film,
  Flag,
  Heart,
  Layers,
  MapPin,
  Maximize2,
  Scale,
  Share2,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { LazyMap } from "@/components/map/LazyMap";
import { OwnerListingBar } from "@/components/properties/OwnerListingBar";
import { rememberViewed, toggleCompare, useLocalList } from "@/lib/local-lists";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { WhatsAppButton } from "@/components/ui/WhatsAppIcon";
import { useActuHome } from "@/context/ActuHomeContext";
import { formatPrice, formatRelativeDate } from "@/lib/whatsapp";
import { propertyHeadline } from "@/lib/seo/text";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";
import type { Agency, Property, ReportReason } from "@/types/actuhome";

export function PropertyDetailClient({
  propertyId,
  initialProperty,
  initialAgency,
}: {
  propertyId: string;
  /** Annonce lue côté serveur : la page s'affiche complète dès le HTML (moteurs de recherche, connexions lentes). */
  initialProperty?: Property;
  initialAgency?: Agency;
}) {
  const {
    data,
    isLoading,
    currentUser,
    currentUserAgency,
    openAuthModal,
    getPropertyById,
    getAgencyById,
    openWhatsAppForProperty,
    toggleFavorite,
    submitReport,
    submitReview,
    updateReview,
    deleteReview,
    showToast,
  } = useActuHome();

  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const swipeStartX = React.useRef<number | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<"photos" | "video">("photos");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>("already_sold");
  const [reportDetails, setReportDetails] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  // Tant que les données du site ne sont pas chargées, on affiche l'annonce reçue du serveur.
  const property = getPropertyById(propertyId) ?? (data ? undefined : initialProperty);
  const agency = property
    ? getAgencyById(property.agencyId) ?? (initialAgency?.id === property.agencyId ? initialAgency : undefined)
    : undefined;
  const isFav = property
    ? data?.favorites.includes(property.id) ?? false
    : false;

  const otherAgencyProperties = useMemo(() => {
    if (!data || !property) return [];
    return data.properties
      .filter(
        (p) =>
          p.agencyId === property.agencyId &&
          p.id !== property.id &&
          p.status === "active"
      )
      .slice(0, 3);
  }, [data, property]);

  const agencyReviews = useMemo(() => {
    if (!data || !agency) return [];
    return data.reviews.filter((r) => r.agencyId === agency.id);
  }, [data, agency]);

  const compareIds = useLocalList("compare");
  const propertyFound = Boolean(property);
  useEffect(() => {
    if (propertyFound) rememberViewed(propertyId);
  }, [propertyFound, propertyId]);

  if (isLoading && !property) {
    return (
      <AppShell>
        <div className="max-w-5xl mx-auto px-4 pt-6 space-y-4">
          <div className="h-80 rounded-2xl bg-slate-200 animate-pulse" />
          <div className="h-44 rounded-2xl bg-slate-200 animate-pulse" />
        </div>
      </AppShell>
    );
  }

  if (!property) {
    return (
      <AppShell>
        <div className="max-w-xl mx-auto px-4 pt-16 text-center space-y-4">
          <h1 className="text-xl font-bold text-[#0F172A]">
            Cette annonce n&apos;est plus disponible
          </h1>
          <Link prefetch={false}
            href="/"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1E3A5F] text-white text-sm font-bold"
          >
            <ArrowLeft className="w-4 h-4" />
            Retour au fil d&apos;actualité
          </Link>
        </div>
      </AppShell>
    );
  }

  const priceFormatted = formatPrice(
    property.price,
    property.pricePeriod,
    property.currency
  );
  const isOwner = Boolean(currentUser && currentUserAgency?.id === property.agencyId);
  const inCompare = compareIds.includes(property.id);
  const handleCompare = () => {
    if (!toggleCompare(property.id)) {
      showToast("Le comparateur contient déjà 3 biens. Retirez-en un pour ajouter celui-ci.", "warning");
      return;
    }
    showToast(inCompare ? "Retiré du comparateur." : "Ajouté au comparateur.", "info");
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      await navigator
        .share({
          title: property.title,
          text: `${priceFormatted} — ${property.neighborhood}`,
          url: shareUrl,
        })
        .catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      showToast("Lien Open Graph copié dans le presse-papier !", "info");
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agency) return;
    await submitReport({
      propertyId: property.id,
      agencyId: agency.id,
      reason: reportReason,
      details: reportDetails,
    });
    setReportOpen(false);
    setReportDetails("");
  };

  const myReview = agencyReviews.find((review) => review.isMine);

  const openReview = () => {
    setReviewRating(myReview?.rating ?? 5);
    setReviewComment(myReview?.comment ?? "");
    setReviewOpen(true);
  };

  const handleDeleteReview = async () => {
    if (!myReview) return;
    if (!window.confirm("Supprimer définitivement votre avis ?")) return;
    if (await deleteReview(myReview.id)) {
      setReviewOpen(false);
      setReviewComment("");
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!agency || !reviewComment.trim()) return;
    if (myReview) {
      if (await updateReview(myReview.id, { rating: reviewRating, comment: reviewComment.trim() })) {
        setReviewOpen(false);
      }
      return;
    }
    try {
      await submitReview({
        agencyId: agency.id,
        authorName: currentUser?.fullName ?? "",
        rating: reviewRating,
        comment: reviewComment,
      });
      setReviewOpen(false);
      setReviewComment("");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Impossible d'envoyer votre avis.",
        "error"
      );
    }
  };

  return (
    <AppShell hideMobileBottomNav>
      <div className="max-w-5xl mx-auto px-3 sm:px-6 pt-4 pb-28 space-y-6">
        {/* Top Breadcrumb + Share + Favorite */}
        <div className="flex items-center justify-between gap-2">
          <Link prefetch={false}
            href="/"
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-[#1E3A5F] hover:underline"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="sm:hidden">Retour</span>
            <span className="hidden sm:inline">Retour aux annonces</span>
          </Link>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void toggleFavorite(property.id)}
              aria-label={isFav ? "Retirer des favoris" : "Ajouter aux favoris"}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                isFav
                  ? "border-rose-200 bg-rose-50 text-rose-600"
                  : "border-slate-200 bg-white text-[#64748B]"
              }`}
            >
              <Heart className={`w-4 h-4 ${isFav ? "fill-rose-500 text-rose-500" : ""}`} />
              <span className="hidden min-[400px]:inline">Favori</span>
            </button>

            <button
              type="button"
              onClick={handleCompare}
              aria-pressed={inCompare}
              aria-label={inCompare ? "Retirer du comparateur" : "Comparer ce bien"}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer ${
                inCompare ? "border-[#1E3A5F] bg-[#1E3A5F] text-white" : "border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50"
              }`}
            >
              <Scale className="w-4 h-4" />
              <span className="hidden sm:inline">{inCompare ? "Comparé" : "Comparer"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              aria-label="Partager"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span className="hidden min-[400px]:inline">Partager</span>
            </button>

            <button
              type="button"
              onClick={() => setReportOpen(true)}
              aria-label="Signaler l’annonce"
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[#64748B] hover:text-rose-600 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Signaler</span>
            </button>
          </div>
        </div>

        {isOwner && <OwnerListingBar property={property} />}

        {/* Galerie Photo Plein Écran + Vidéo */}
        <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm overflow-hidden shadow-2xs">
          {property.videoUrl && (
            <div className="px-4 py-2.5 border-b border-slate-100 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMediaTab("photos")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  mediaTab === "photos"
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-slate-100 text-[#64748B]"
                }`}
              >
                Photos ({property.images.length})
              </button>
              <button
                type="button"
                onClick={() => setMediaTab("video")}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  mediaTab === "video"
                    ? "bg-[#1E3A5F] text-white"
                    : "bg-slate-100 text-[#64748B]"
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Visite vidéo
              </button>
            </div>
          )}

          {mediaTab === "video" && property.videoUrl ? (
            <div className="h-[320px] sm:h-[460px] bg-slate-950 flex items-center justify-center">
              <video
                src={property.videoUrl}
                poster={firstPropertyImage(property.images)}
                controls
                playsInline
                className="w-full h-full object-contain"
              />
            </div>
          ) : (
            <div>
              <div
                className="relative aspect-[4/3] sm:aspect-auto sm:h-[480px] bg-slate-100 overflow-hidden"
                onTouchStart={(e) => {
                  swipeStartX.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  const count = property.images.length;
                  if (swipeStartX.current === null || count < 2) return;
                  const delta = (e.changedTouches[0]?.clientX ?? 0) - swipeStartX.current;
                  swipeStartX.current = null;
                  if (Math.abs(delta) < 40) return;
                  setSelectedImageIndex((i) => (delta < 0 ? (i + 1) % count : (i - 1 + count) % count));
                }}
              >
                <img
                  key={selectedImageIndex}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  src={property.images[selectedImageIndex] || firstPropertyImage(property.images)}
                  alt={`${propertyHeadline(property)}${property.images.length > 1 ? ` – photo ${selectedImageIndex + 1}` : ""}`}
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-full object-cover cursor-zoom-in animate-fade-in"
                />
                {property.images.length > 1 && (
                  <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white tabular-nums">
                    {selectedImageIndex + 1}/{property.images.length}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-xl bg-black/65 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Plein écran
                </button>
              </div>
              {property.images.length > 1 && (
                <div className="p-3 flex items-center gap-2 overflow-x-auto no-scrollbar">
                  {property.images.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedImageIndex(idx)}
                      className={`w-20 h-14 rounded-xl overflow-hidden border-2 shrink-0 cursor-pointer ${
                        idx === selectedImageIndex
                          ? "border-[#1E3A5F]"
                          : "border-transparent opacity-70 hover:opacity-100"
                      }`}
                    >
                      <img loading="lazy" decoding="async" src={img} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Grille Détails + Encart Agence */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Colonne principale */}
          <div className="lg:col-span-8 space-y-6">
            <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[#1E3A5F] text-white text-xs font-bold uppercase">
                  {property.transactionType}
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-100 text-[#0F172A] text-xs font-semibold capitalize">
                  {property.propertyType}
                </span>
                {property.isSponsored && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B]/15 text-[#B45309] text-xs font-bold">
                    <Sparkles className="w-3 h-3 text-[#F59E0B]" />
                    Sponsorisé
                  </span>
                )}
                <span className="ml-auto text-xs text-[#64748B] tabular-nums">
                  Réf. #{property.refCode} • {formatRelativeDate(property.createdAt)}
                </span>
              </div>

              <div>
                <div className="ah-price text-[1.9rem] leading-tight sm:text-[2.4rem] text-[#0F1E3A]">
                  {priceFormatted}
                </div>
                <h1 className="text-lg sm:text-xl font-bold text-[#0F172A] mt-1">
                  {property.title}
                </h1>
                <div className="flex items-center gap-1.5 text-sm text-[#64748B] mt-1.5">
                  <MapPin className="w-4 h-4 text-[#1E3A5F]" />
                  <span>
                    {formatPlace(property.neighborhood, property.city)}
                    {property.addressHint ? ` — ${property.addressHint}` : ""}
                  </span>
                </div>
              </div>

              {/* Caractéristiques complètes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <div className="text-[11px] text-[#64748B] font-medium">Surface</div>
                  <div className="text-base font-extrabold text-[#0F172A] tabular-nums flex items-center gap-1.5 mt-0.5">
                    <Maximize2 className="w-4 h-4 text-[#1E3A5F]" />
                    {property.surfaceM2 > 0 ? `${property.surfaceM2} m²` : "Non précisée"}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <div className="text-[11px] text-[#64748B] font-medium">Pièces</div>
                  <div className="text-base font-extrabold text-[#0F172A] tabular-nums flex items-center gap-1.5 mt-0.5">
                    <Layers className="w-4 h-4 text-[#1E3A5F]" />
                    {property.rooms}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <div className="text-[11px] text-[#64748B] font-medium">Chambres</div>
                  <div className="text-base font-extrabold text-[#0F172A] tabular-nums flex items-center gap-1.5 mt-0.5">
                    <BedDouble className="w-4 h-4 text-[#1E3A5F]" />
                    {property.bedrooms}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-100">
                  <div className="text-[11px] text-[#64748B] font-medium">Salles de bain</div>
                  <div className="text-base font-extrabold text-[#0F172A] tabular-nums flex items-center gap-1.5 mt-0.5">
                    <Bath className="w-4 h-4 text-[#1E3A5F]" />
                    {property.bathrooms}
                  </div>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-2 pt-2">
                <h2 className="text-sm font-bold text-[#0F172A]">Description du bien</h2>
                <p className="text-sm text-[#0F172A]/85 leading-relaxed whitespace-pre-line">
                  {property.description}
                </p>
              </div>

              {/* Atouts */}
              {property.features.length > 0 && (
                <div className="space-y-2 pt-2">
                  <h2 className="text-sm font-bold text-[#0F172A]">Points forts & équipements</h2>
                  <div className="flex flex-wrap gap-2">
                    {property.features.map((feat) => (
                      <span
                        key={feat}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold text-[#0F172A]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#25D366]" />
                        {feat}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Statistiques publiques d'intérêt */}
              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-[#64748B] tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-4 h-4" />
                  {property.viewsCount} vues
                </span>
                <span>•</span>
                <span>
                  {property.whatsappClicksCount} contacts WhatsApp déclenchés
                </span>
              </div>
            </div>

            {/* Carte de localisation approximative */}
            <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Localisation approximative — {property.neighborhood}
                </h2>
                <span className="text-xs text-[#64748B]">{property.city}</span>
              </div>
              <LazyMap properties={[property]} heightClass="h-[280px]" />
            </div>
          </div>

          {/* Colonne droite : Encart Profil Vendeur / Agence */}
          <aside className="lg:col-span-4 space-y-4">
            {agency && (
              <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-5 space-y-4 shadow-2xs">
                <Link prefetch={false}
                  href={`/agences/${agency.slug}`}
                  className="flex items-center gap-3 group"
                >
                  <img
                    loading="lazy"
                    decoding="async"
                    src={agency.logoUrl}
                    alt={agency.name}
                    className="w-14 h-14 rounded-full object-cover border border-slate-200"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-base font-bold text-[#0F172A] truncate group-hover:text-[#1E3A5F]">
                        {agency.name}
                      </span>
                      {agency.isVerified && <VerifiedBadge size="md" />}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {agency.accountType === "agency"
                        ? "Agence immobilière"
                        : "Vendeur particulier"}
                    </div>
                  </div>
                </Link>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                    <div className="text-[#64748B]">Fiabilité</div>
                    <div className="font-bold text-[#0F172A] flex items-center gap-1 mt-0.5 tabular-nums">
                      <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                      {agencyReviews.length > 0
                        ? `${agency.reactivityScore.toFixed(1)}/5`
                        : "Nouveau profil"}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#F8FAFC] border border-slate-100">
                    <div className="text-[#64748B]">Réponse</div>
                    <div className="font-bold text-[#0F172A] flex items-center gap-1 mt-0.5">
                      <Clock className="w-3.5 h-3.5 text-[#1E3A5F]" />
                      {agency.responseTimeLabel}
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#64748B] leading-relaxed">{agency.bio}</p>

                <WhatsAppButton
                  label="Discuter sur WhatsApp"
                  onClick={() => openWhatsAppForProperty(property, "detail")}
                  className="w-full"
                />

                <div className="flex items-center justify-between pt-1">
                  <Link prefetch={false}
                    href={`/agences/${agency.slug}`}
                    className="text-xs font-bold text-[#1E3A5F] hover:underline"
                  >
                    Voir tous ses biens →
                  </Link>
                  {(!currentUser ||
                    (currentUser.role === "client" &&
                      currentUserAgency?.id !== agency.id)) && (
                    <button
                      type="button"
                      onClick={() => {
                        if (!currentUser) {
                          openAuthModal("login");
                          return;
                        }
                        openReview();
                      }}
                      className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                    >
                      {!currentUser ? "Connectez-vous pour noter" : myReview ? "Modifier mon avis" : "Noter le profil"}
                    </button>
                  )}
                </div>

                {agencyReviews.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2.5">
                    <div className="text-xs font-bold text-[#0F172A]">
                      Dernier avis client
                    </div>
                    <div className="p-3 rounded-xl bg-[#F8FAFC] text-xs space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#0F172A]">
                          {agencyReviews[0].authorName}
                        </span>
                        <span className="text-[#F59E0B] font-bold tabular-nums">
                          ★ {agencyReviews[0].rating}/5
                        </span>
                      </div>
                      <p className="text-[#64748B]">{agencyReviews[0].comment}</p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Autres biens de l'agence */}
            {otherAgencyProperties.length > 0 && (
              <div className="bg-white rounded-3xl border border-slate-200/70 shadow-sm p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#0F172A]">
                  Autres biens de ce vendeur
                </h3>
                <div className="space-y-2.5">
                  {otherAgencyProperties.map((p) => (
                    <Link prefetch={false}
                      key={p.id}
                      href={`/biens/${p.id}`}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-[#F8FAFC] transition-colors"
                    >
                      <img
                        loading="lazy"
                        decoding="async"
                        src={firstPropertyImage(p.images)}
                        alt={propertyHeadline(p)}
                        className="w-14 h-14 rounded-xl object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1E3A5F] tabular-nums">
                          {formatPrice(p.price, p.pricePeriod, p.currency)}
                        </div>
                        <div className="text-xs font-semibold text-[#0F172A] truncate">
                          {p.title}
                        </div>
                        <div className="text-[11px] text-[#64748B] truncate">
                          {p.neighborhood}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>

      {/* Barre flottante fixe en bas : Prix + Discuter sur WhatsApp */}
      <div className="fixed bottom-0 inset-x-0 z-40 bg-white/90 backdrop-blur-xl border-t border-slate-200/70 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-12px_30px_-18px_rgba(15,30,58,0.3)] animate-fade-up">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-[#64748B] truncate">
              {property.title}
            </div>
            <div className="truncate whitespace-nowrap text-base sm:text-xl font-extrabold text-[#0F172A] tabular-nums">
              {priceFormatted}
            </div>
          </div>

          <WhatsAppButton
            label="Discuter sur WhatsApp"
            onClick={() => openWhatsAppForProperty(property, "detail")}
            className="shrink-0 px-4 py-3 sm:px-5"
          />
        </div>
      </div>

      {/* Lightbox Photo Plein Écran */}
      {lightboxOpen && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/95 flex flex-col items-center justify-center p-4">
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            loading="lazy"
            decoding="async"
            src={property.images[selectedImageIndex] || firstPropertyImage(property.images)}
            alt={`${propertyHeadline(property)}${property.images.length > 1 ? ` – photo ${selectedImageIndex + 1}` : ""}`}
            className="max-w-full max-h-[82vh] object-contain rounded-xl"
          />
          <div className="flex gap-2 mt-4">
            {property.images.map((img, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSelectedImageIndex(i)}
                className={`w-14 h-10 rounded-lg overflow-hidden border-2 cursor-pointer ${
                  i === selectedImageIndex ? "border-white" : "border-transparent opacity-50"
                }`}
              >
                <img loading="lazy" decoding="async" src={img} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Modal Signalement */}
      {reportOpen && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                Signaler cette annonce
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="p-1 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#64748B]">Motif</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full h-10 px-3 rounded-xl border border-slate-200 text-sm"
              >
                <option value="already_sold">Bien déjà vendu ou loué</option>
                <option value="fraud">Annonce suspecte / fraude potentielle</option>
                <option value="wrong_price">Prix ou informations erronés</option>
                <option value="duplicate">Annonce en double</option>
                <option value="inappropriate">Contenu inapproprié</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-[#64748B]">Précisions</label>
              <textarea
                rows={3}
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Décrivez brièvement le problème constaté..."
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#64748B]"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
              >
                Envoyer le signalement
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal avis client */}
      {reviewOpen && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReview}
            className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#0F172A]">
                {myReview ? "Modifier votre avis" : "Votre avis client"}
              </h3>
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="p-1 text-[#64748B]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#64748B]">Note</label>
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setReviewRating(n)}
                    className="p-1 cursor-pointer"
                  >
                    <Star
                      className={`w-6 h-6 ${
                        n <= reviewRating
                          ? "fill-[#F59E0B] text-[#F59E0B]"
                          : "text-slate-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <textarea
              required
              rows={3}
              maxLength={1500}
              placeholder="Partagez votre expérience avec ce vendeur (1 500 caractères maximum)."
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
            <p className="text-[11px] text-[#64748B]">
              Votre nom de compte sera affiché. Les avis ne sont pas vérifiés comme contacts WhatsApp.
            </p>

            <div className="flex flex-wrap items-center justify-end gap-2">
              {myReview && (
                <button
                  type="button"
                  onClick={() => void handleDeleteReview()}
                  className="mr-auto px-3 py-2 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-50"
                >
                  Supprimer mon avis
                </button>
              )}
              <button
                type="button"
                onClick={() => setReviewOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-[#64748B]"
              >
                Fermer
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
              >
                {myReview ? "Enregistrer" : "Publier l’avis"}
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
