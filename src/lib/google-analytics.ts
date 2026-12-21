/**
 * Google Analytics 4 (facultatif). Actif seulement si NEXT_PUBLIC_GA_ID (« G-XXXXXXX ») est défini sur Vercel.
 * Cet identifiant est public par nature (il apparaît dans la page) : ce n'est pas un secret.
 * Le script Google n'est chargé qu'après le consentement du visiteur.
 */
const RAW_GA_ID = process.env.NEXT_PUBLIC_GA_ID ?? "";
export const GA_ID = /^G-[A-Z0-9]{4,20}$/.test(RAW_GA_ID) ? RAW_GA_ID : "";

export const ANALYTICS_CONSENT_KEY = "actuhome:analytics-consent";
export const CONSENT_RESET_EVENT = "actuhome:consent-reset";

export type AnalyticsConsent = "granted" | "denied";

type Gtag = (...args: unknown[]) => void;

/** Envoie un événement à Google Analytics s'il est chargé (consentement donné) ; sinon ne fait rien. */
export function gaEvent(name: string, params: Record<string, string | number | undefined> = {}) {
  if (typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag === "function") gtag("event", name, params);
}

/** Le navigateur demande à ne pas être suivi (Do Not Track / Global Privacy Control). */
export function browserRefusesTracking(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}
