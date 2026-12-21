"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/**
 * Mesure d'audience sans cookie : envoie la page vue au serveur, qui ne garde que des totaux.
 * La première page d'un chargement porte la provenance (site référent, utm_source).
 * Respecte « Do Not Track » et « Global Privacy Control ».
 */
export function VisitTracker() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!pathname) return;
    const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
    if (nav.doNotTrack === "1" || nav.globalPrivacyControl === true || nav.webdriver) return;

    const entry = first.current;
    first.current = false;
    let utm = "";
    try {
      utm = new URLSearchParams(window.location.search).get("utm_source") ?? "";
    } catch {}
    const payload = JSON.stringify({
      path: pathname,
      entry,
      referrer: entry ? document.referrer : "",
      utm: entry ? utm : "",
    });
    void fetch("/api/analytics/visit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  }, [pathname]);

  return null;
}
