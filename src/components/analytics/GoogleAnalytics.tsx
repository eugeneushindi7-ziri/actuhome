"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useState } from "react";
import {
  ANALYTICS_CONSENT_KEY,
  CONSENT_RESET_EVENT,
  GA_ID,
  browserRefusesTracking,
  type AnalyticsConsent,
} from "@/lib/google-analytics";

/**
 * Google Analytics 4 avec consentement préalable.
 * - Sans identifiant GA configuré : rien n'est affiché ni chargé.
 * - Tant que le visiteur n'a pas accepté : aucun script Google, aucun cookie.
 * - « Do Not Track » / « Global Privacy Control » : traité comme un refus, sans bandeau.
 */
export function GoogleAnalytics() {
  const [consent, setConsent] = useState<AnalyticsConsent | "unknown" | "pending">("pending");

  useEffect(() => {
    if (!GA_ID) return;
    const read = () => {
      if (browserRefusesTracking()) return setConsent("denied");
      try {
        const saved = localStorage.getItem(ANALYTICS_CONSENT_KEY);
        setConsent(saved === "granted" || saved === "denied" ? saved : "unknown");
      } catch {
        setConsent("unknown");
      }
    };
    read();
    const onReset = () => {
      try {
        localStorage.removeItem(ANALYTICS_CONSENT_KEY);
      } catch {}
      // Les cookies Google déjà posés sont retirés si le visiteur change d'avis.
      document.cookie.split(";").forEach((c) => {
        const name = c.split("=")[0].trim();
        if (name.startsWith("_ga")) {
          document.cookie = `${name}=; Max-Age=0; path=/; domain=.${location.hostname.replace(/^www\./, "")}`;
          document.cookie = `${name}=; Max-Age=0; path=/`;
        }
      });
      read();
    };
    window.addEventListener(CONSENT_RESET_EVENT, onReset);
    return () => window.removeEventListener(CONSENT_RESET_EVENT, onReset);
  }, []);

  if (!GA_ID) return null;

  const choose = (value: AnalyticsConsent) => {
    try {
      localStorage.setItem(ANALYTICS_CONSENT_KEY, value);
    } catch {}
    setConsent(value);
  };

  return (
    <>
      {consent === "granted" && (
        <>
          <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`} strategy="lazyOnload" />
          <Script id="ga4-init" strategy="lazyOnload">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;gtag('js',new Date());gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'granted'});gtag('config','${GA_ID}');`}
          </Script>
        </>
      )}
      {consent === "unknown" && (
        <div
          role="dialog"
          aria-label="Mesure d'audience"
          className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-4 text-sm text-[#475569] shadow-xl md:bottom-4"
        >
          <p>
            Acceptez-vous que nous mesurions l&apos;audience avec <strong className="text-[#0F172A]">Google Analytics</strong> (cookies
            de statistiques, aucune publicité) ?{" "}
            <Link href="/confidentialite#cookies" className="font-semibold text-[#1E3A5F] underline">
              En savoir plus
            </Link>
          </p>
          <div className="mt-3 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => choose("denied")}
              className="h-9 rounded-xl border border-slate-200 px-4 text-sm font-bold text-[#0F172A] hover:bg-slate-50"
            >
              Refuser
            </button>
            <button
              type="button"
              onClick={() => choose("granted")}
              className="h-9 rounded-xl bg-[#1E3A5F] px-4 text-sm font-bold text-white hover:bg-[#162C49]"
            >
              Accepter
            </button>
          </div>
        </div>
      )}
    </>
  );
}

/** Bouton « changer mon choix » (politique de confidentialité). */
export function AnalyticsConsentReset() {
  if (!GA_ID) return null;
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(CONSENT_RESET_EVENT))}
      className="font-semibold text-[#1E3A5F] underline"
    >
      Modifier mon choix pour Google Analytics
    </button>
  );
}
