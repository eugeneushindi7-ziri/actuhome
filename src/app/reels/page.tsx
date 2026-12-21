"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Heart,
  MapPin,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { WhatsAppButton, WhatsAppIcon } from "@/components/ui/WhatsAppIcon";
import { useActuHome } from "@/context/ActuHomeContext";
import { useSiteSettings } from "@/lib/use-site-settings";
import { FeatureClosed } from "@/components/layout/FeatureClosed";
import { firstPropertyImage, formatPlace } from "@/lib/media-placeholders";
import { formatPrice } from "@/lib/whatsapp";

export default function ReelsPage() {
  const settings = useSiteSettings();
  if (!settings.features.reelsEnabled) {
    return <FeatureClosed title="Vidéos indisponibles" text="Les vidéos sont momentanément désactivées. Retrouvez toutes les annonces sur l’accueil et la carte." />;
  }
  return <ReelsPageContent />;
}

function ReelsPageContent() {
  const {
    data,
    isLoading,
    getAgencyById,
    openWhatsAppForProperty,
    toggleFavorite,
    showToast,
  } = useActuHome();

  const [muted, setMuted] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});
  const containerRef = useRef<HTMLDivElement | null>(null);

  const reelProperties = useMemo(() => {
    if (!data) return [];
    const withVideo = data.properties.filter(
      (p) => p.status === "active" && p.videoUrl
    );
    const withoutVideo = data.properties.filter(
      (p) => p.status === "active" && !p.videoUrl
    );
    return [...withVideo, ...withoutVideo.slice(0, 3)];
  }, [data]);

  const scrollToReel = (index: number) => {
    const clamped = Math.max(0, Math.min(reelProperties.length - 1, index));
    setActiveIndex(clamped);
    const el = containerRef.current;
    if (el) {
      el.scrollTo({ top: clamped * el.clientHeight, behavior: "smooth" });
    }
  };

  const handleShare = async (id: string, title: string) => {
    const url = `${window.location.origin}/biens/${id}`;
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => {});
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(url);
      showToast("Lien du Reel copié !", "info");
    }
  };

  return (
    <AppShell>
      <div className="max-w-lg mx-auto md:pt-4">
        {isLoading ? (
          <div className="h-[calc(100dvh-130px)] md:rounded-3xl bg-slate-900 animate-pulse" />
        ) : (
          <div className="relative">
            {/* Vertical Snap-Scroll Container */}
            <div
              ref={containerRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const idx = Math.round(el.scrollTop / Math.max(1, el.clientHeight));
                if (idx !== activeIndex) setActiveIndex(idx);
              }}
              className="h-[calc(100dvh-130px)] md:h-[calc(100dvh-105px)] overflow-y-scroll snap-y snap-mandatory no-scrollbar md:rounded-3xl bg-slate-950 shadow-2xl"
            >
              {reelProperties.map((prop) => {
                const agency = getAgencyById(prop.agencyId);
                const isFav = data?.favorites.includes(prop.id) ?? false;
                const showVideo = prop.videoUrl && !failedVideos[prop.id];

                return (
                  <div
                    key={prop.id}
                    className="relative w-full h-[calc(100dvh-130px)] md:h-[calc(100dvh-105px)] snap-start shrink-0 overflow-hidden bg-slate-900"
                  >
                    {showVideo ? (
                      <video
                        src={prop.videoUrl}
                        poster={firstPropertyImage(prop.images)}
                        autoPlay
                        loop
                        muted={muted}
                        playsInline
                        onError={() =>
                          setFailedVideos((prev) => ({ ...prev, [prop.id]: true }))
                        }
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <img
                        loading="lazy"
                        decoding="async"
                        src={firstPropertyImage(prop.images)}
                        alt={prop.title}
                        className="w-full h-full object-cover scale-105 transition-transform duration-[8000ms]"
                      />
                    )}

                    {/* Gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-transparent to-black/85 pointer-events-none" />

                    {/* Top Controls */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 rounded-full bg-black/50 backdrop-blur-md text-white text-xs font-bold">
                          Visite Vidéo
                        </span>
                        {prop.isSponsored && (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F59E0B] text-white text-xs font-bold">
                            <Sparkles className="w-3 h-3" />
                            Sponsorisé
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => setMuted((m) => !m)}
                        className="w-9 h-9 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center cursor-pointer"
                        aria-label={muted ? "Activer le son" : "Couper le son"}
                      >
                        {muted ? (
                          <VolumeX className="w-4 h-4" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                      </button>
                    </div>

                    {/* Right-side Social Overlay Actions (WhatsApp, Favori, Partage) */}
                    <div className="absolute right-3 bottom-36 z-20 flex flex-col items-center gap-4">
                      {agency && (
                        <Link prefetch={false}
                          href={`/agences/${agency.slug}`}
                          className="relative block"
                        >
                          <img
                            loading="lazy"
                            decoding="async"
                            src={agency.logoUrl}
                            alt={agency.name}
                            className="w-11 h-11 rounded-full object-cover border-2 border-white shadow-md"
                          />
                          {agency.isVerified && (
                            <span className="absolute -bottom-1 -right-1 bg-white rounded-full p-0.5">
                              <VerifiedBadge size="sm" />
                            </span>
                          )}
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => openWhatsAppForProperty(prop, "reel")}
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <div className="w-11 h-11 rounded-full bg-[#25D366] hover:bg-[#1EBE57] text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-110">
                          <WhatsAppIcon className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
                          {prop.whatsappClicksCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void toggleFavorite(prop.id)}
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <div className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Heart
                            className={`w-5 h-5 ${
                              isFav ? "fill-rose-500 text-rose-500" : ""
                            }`}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-white drop-shadow tabular-nums">
                          {prop.favoritesCount}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleShare(prop.id, prop.title)}
                        className="flex flex-col items-center gap-1 cursor-pointer group"
                      >
                        <div className="w-11 h-11 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform">
                          <Share2 className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] font-bold text-white drop-shadow">
                          Partager
                        </span>
                      </button>
                    </div>

                    {/* Bottom Info & WhatsApp CTA */}
                    <div className="absolute bottom-4 left-4 right-16 z-10 space-y-2">
                      {agency && (
                        <Link prefetch={false}
                          href={`/agences/${agency.slug}`}
                          className="inline-flex items-center gap-1.5 text-white font-bold text-sm"
                        >
                          <span>{agency.name}</span>
                          {agency.isVerified && <VerifiedBadge size="sm" />}
                        </Link>
                      )}

                      <div className="text-xl font-extrabold text-white tabular-nums drop-shadow">
                        {formatPrice(prop.price, prop.pricePeriod, prop.currency)}
                      </div>

                      <p className="text-sm font-semibold text-white/95 line-clamp-2 drop-shadow">
                        {prop.reelCaption || prop.title}
                      </p>

                      <div className="flex items-center gap-1.5 text-xs text-white/85">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {formatPlace(prop.neighborhood, prop.city)}{prop.surfaceM2 > 0 ? ` • ${prop.surfaceM2} m²` : ""}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        <WhatsAppButton
                          compact
                          label="Discuter sur WhatsApp"
                          onClick={() => openWhatsAppForProperty(prop, "reel")}
                          className="flex-1"
                        />
                        <Link prefetch={false}
                          href={`/biens/${prop.id}`}
                          className="h-9 px-3 rounded-xl bg-white/90 hover:bg-white text-[#0F172A] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                        >
                          <span>Fiche</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Reel Up/Down Navigation Controls */}
            <div className="hidden md:flex flex-col gap-2 absolute -right-14 top-1/2 -translate-y-1/2">
              <button
                type="button"
                onClick={() => scrollToReel(activeIndex - 1)}
                disabled={activeIndex === 0}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#1E3A5F] disabled:opacity-40 cursor-pointer"
                aria-label="Vidéo précédente"
              >
                <ChevronUp className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => scrollToReel(activeIndex + 1)}
                disabled={activeIndex >= reelProperties.length - 1}
                className="w-10 h-10 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center text-[#1E3A5F] disabled:opacity-40 cursor-pointer"
                aria-label="Vidéo suivante"
              >
                <ChevronDown className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
