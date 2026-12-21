"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Info, LockKeyhole, Sparkles, X } from "lucide-react";
import { useActuHome } from "@/context/ActuHomeContext";
import { MONETIZATION_OFFERS, formatOfferPrice } from "@/lib/monetization";
import { useSiteSettings } from "@/lib/use-site-settings";
import { PROPERTY_PLACEHOLDER, firstPropertyImage } from "@/lib/media-placeholders";
import { Property, Story } from "@/types/actuhome";

interface BoostModalProps {
  agencyId: string;
  targetType: "property" | "story";
  property?: Property;
  story?: Story;
  onClose: () => void;
}

const BOOST_OFFERS = ["boost_3d", "boost_7d", "boost_14d"] as const;
type BoostOffer = (typeof BOOST_OFFERS)[number];

const BOOST_DETAILS: Record<BoostOffer, string> = {
  boost_3d: "Idéal pour tester la mise en avant",
  boost_7d: "Le meilleur équilibre durée / prix",
  boost_14d: "Visibilité maximale et priorité de classement",
};

/**
 * Sélection du boost puis redirection vers le paiement sécurisé Getapay
 * (/tarifs). Le prix est toujours recalculé côté serveur et l'annonce n'est
 * sponsorisée qu'après confirmation du paiement par le webhook signé.
 */
export function BoostModal({ targetType, property, story, onClose }: BoostModalProps) {
  const router = useRouter();
  const { data } = useActuHome();
  const pricing = useSiteSettings().pricing;
  const [offer, setOffer] = useState<BoostOffer>("boost_7d");

  // Une Story se booste via l'annonce à laquelle elle est liée.
  const targetProperty =
    property ??
    (story?.propertyId
      ? data?.properties.find((item) => item.id === story.propertyId)
      : undefined);
  const canBoost = Boolean(targetProperty && targetProperty.status === "active");

  const goToPayment = () => {
    if (!targetProperty) return;
    const params = new URLSearchParams({ offer, property: targetProperty.id });
    onClose();
    router.push(`/tarifs?${params.toString()}`);
  };

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="boost-modal-title"
    >
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-3 bg-[#1E3A5F] px-4 py-4 text-white sm:px-5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-[#F59E0B]" />
            <div>
              <h2 id="boost-modal-title" className="text-base font-extrabold">
                Booster {targetType === "story" ? "l’annonce de la Story" : "l’annonce"}
              </h2>
              <p className="text-xs text-white/80">Mise en avant sponsorisée ActuHome</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-4 sm:p-5">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-[#F8FAFC] p-3">
            <img
              loading="lazy"
              decoding="async"
              src={(targetProperty ? firstPropertyImage(targetProperty.images) : story?.mediaUrl) || PROPERTY_PLACEHOLDER}
              alt=""
              className="h-12 w-12 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 rounded bg-[#F59E0B]/15 px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                Aperçu sponsorisé
              </span>
              <div className="mt-0.5 truncate text-xs font-bold text-[#0F172A]">
                {targetProperty?.title || story?.caption}
              </div>
            </div>
          </div>

          {canBoost ? (
            <>
              <fieldset className="space-y-2">
                <legend className="mb-2 text-sm font-bold text-[#0F172A]">
                  Choisissez la durée du boost
                </legend>
                {BOOST_OFFERS.map((code) => {
                  const details = MONETIZATION_OFFERS[code];
                  const selected = offer === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setOffer(code)}
                      aria-pressed={selected}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 text-left ${
                        selected
                          ? "border-[#1E3A5F] bg-[#1E3A5F]/5 ring-1 ring-[#1E3A5F]"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0F172A]">{details.label}</div>
                        <div className="text-xs text-[#64748B]">{BOOST_DETAILS[code]}</div>
                      </div>
                      <div className="shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-[#1E3A5F]">
                        {formatOfferPrice(code, "USD", pricing)}
                      </div>
                    </button>
                  );
                })}
              </fieldset>

              <div className="flex gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-3 text-xs leading-5 text-[#475569]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1E3A5F]" />
                <p>
                  L’annonce apparaît en position sponsorisée auprès des visiteurs dont les
                  filtres correspondent, dès que Getapay confirme le paiement
                  (Mobile Money M-Pesa, Airtel, Orange ou carte Visa / Mastercard).
                </p>
              </div>
            </>
          ) : (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900"
            >
              {targetType === "story"
                ? "Liez cette Story à une annonce active pour pouvoir la booster : le boost met en avant l’annonce et sa Story."
                : "Seules les annonces actives peuvent être boostées."}
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-100 bg-[#F8FAFC] px-4 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-[#64748B]"
          >
            Annuler
          </button>
          <button
            type="button"
            disabled={!canBoost}
            onClick={goToPayment}
            className="inline-flex cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl bg-[#F59E0B] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm hover:bg-[#D97706] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <LockKeyhole className="h-3.5 w-3.5" />
            Payer {formatOfferPrice(offer, "USD", pricing)}
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
