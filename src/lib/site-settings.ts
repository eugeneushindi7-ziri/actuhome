/**
 * Réglages du site modifiables depuis l'espace administrateur, sans toucher au code.
 * Ce module est partagé client/serveur : aucune dépendance serveur ici.
 */

export const PRICED_OFFERS = ["badge_blue", "boost_3d", "boost_7d", "boost_14d", "premium"] as const;
export type PricedOffer = (typeof PRICED_OFFERS)[number];

export type AnnouncementTone = "info" | "promo" | "warning";

export interface SiteSettings {
  announcement: {
    enabled: boolean;
    text: string;
    linkLabel: string;
    linkUrl: string;
    tone: AnnouncementTone;
  };
  home: {
    heroTitle: string;
    heroSubtitle: string;
  };
  pricing: {
    /** Prix de base en centimes de dollar. */
    pricesUsdCents: Record<PricedOffer, number>;
    cdfPerUsd: number;
    promotion: {
      enabled: boolean;
      percent: number;
      label: string;
      /** Date ISO de fin ; vide = sans date de fin. */
      endsAt: string;
    };
  };
  features: {
    registrationsOpen: boolean;
    publishingOpen: boolean;
    storiesEnabled: boolean;
    reelsEnabled: boolean;
    mobileMoneyEnabled: boolean;
    cardPaymentsEnabled: boolean;
  };
  maintenance: {
    enabled: boolean;
    message: string;
  };
  contact: {
    supportEmail: string;
    supportWhatsapp: string;
    facebookUrl: string;
    instagramUrl: string;
    tiktokUrl: string;
  };
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  announcement: {
    enabled: false,
    text: "",
    linkLabel: "",
    linkUrl: "",
    tone: "info",
  },
  home: {
    heroTitle: "Trouvez votre maison, parlez directement au vendeur.",
    heroSubtitle: "",
  },
  pricing: {
    pricesUsdCents: {
      badge_blue: 300,
      boost_3d: 100,
      boost_7d: 200,
      boost_14d: 400,
      premium: 1000,
    },
    cdfPerUsd: 2400,
    promotion: { enabled: false, percent: 0, label: "", endsAt: "" },
  },
  features: {
    registrationsOpen: true,
    publishingOpen: true,
    storiesEnabled: true,
    reelsEnabled: true,
    mobileMoneyEnabled: true,
    cardPaymentsEnabled: true,
  },
  maintenance: {
    enabled: false,
    message: "ActuHome fait peau neuve. Nous revenons très vite !",
  },
  contact: {
    supportEmail: "actuhome@gmail.com",
    supportWhatsapp: "",
    facebookUrl: "",
    instagramUrl: "",
    tiktokUrl: "",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, fallback: string, max: number): string {
  if (typeof value !== "string") return fallback;
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max);
}

function cleanBool(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

function cleanInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/** Lien interne (/tarifs) ou externe en https uniquement. */
export function cleanLink(value: unknown): string {
  const text = cleanText(value, "", 500);
  if (!text) return "";
  if (text.startsWith("/") && !text.startsWith("//") && !text.includes("\\")) return text;
  try {
    const url = new URL(text);
    return url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function cleanEmail(value: unknown, fallback: string): string {
  const text = cleanText(value, fallback, 254).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text) ? text : text ? fallback : "";
}

function cleanDate(value: unknown): string {
  const text = cleanText(value, "", 40);
  if (!text) return "";
  const time = new Date(text).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : "";
}

/**
 * Fusionne une saisie (partielle ou non fiable) avec les valeurs par défaut.
 * Toute valeur invalide est remplacée par la valeur de repli : le site ne peut
 * jamais recevoir une configuration cassée.
 */
export function normalizeSiteSettings(input: unknown, base: SiteSettings = DEFAULT_SITE_SETTINGS): SiteSettings {
  const src = isRecord(input) ? input : {};
  const a = isRecord(src.announcement) ? src.announcement : {};
  const h = isRecord(src.home) ? src.home : {};
  const p = isRecord(src.pricing) ? src.pricing : {};
  const prices = isRecord(p.pricesUsdCents) ? p.pricesUsdCents : {};
  const promo = isRecord(p.promotion) ? p.promotion : {};
  const f = isRecord(src.features) ? src.features : {};
  const m = isRecord(src.maintenance) ? src.maintenance : {};
  const c = isRecord(src.contact) ? src.contact : {};
  const tone = a.tone === "promo" || a.tone === "warning" || a.tone === "info" ? a.tone : base.announcement.tone;

  const pricesUsdCents = Object.fromEntries(
    PRICED_OFFERS.map((offer) => [
      offer,
      // Getapay refuse les montants trop faibles : 0,50 $ minimum, 1 000 $ maximum.
      cleanInt(prices[offer], base.pricing.pricesUsdCents[offer], 50, 100_000),
    ])
  ) as Record<PricedOffer, number>;

  const features = {
    registrationsOpen: cleanBool(f.registrationsOpen, base.features.registrationsOpen),
    publishingOpen: cleanBool(f.publishingOpen, base.features.publishingOpen),
    storiesEnabled: cleanBool(f.storiesEnabled, base.features.storiesEnabled),
    reelsEnabled: cleanBool(f.reelsEnabled, base.features.reelsEnabled),
    mobileMoneyEnabled: cleanBool(f.mobileMoneyEnabled, base.features.mobileMoneyEnabled),
    cardPaymentsEnabled: cleanBool(f.cardPaymentsEnabled, base.features.cardPaymentsEnabled),
  };
  // Au moins un moyen de paiement reste disponible.
  if (!features.mobileMoneyEnabled && !features.cardPaymentsEnabled) {
    features.mobileMoneyEnabled = true;
  }

  return {
    announcement: {
      enabled: cleanBool(a.enabled, base.announcement.enabled),
      text: cleanText(a.text, base.announcement.text, 220),
      linkLabel: cleanText(a.linkLabel, base.announcement.linkLabel, 40),
      linkUrl: a.linkUrl === undefined ? base.announcement.linkUrl : cleanLink(a.linkUrl),
      tone,
    },
    home: {
      heroTitle: cleanText(h.heroTitle, base.home.heroTitle, 120) || DEFAULT_SITE_SETTINGS.home.heroTitle,
      heroSubtitle: cleanText(h.heroSubtitle, base.home.heroSubtitle, 300),
    },
    pricing: {
      pricesUsdCents,
      cdfPerUsd: cleanInt(p.cdfPerUsd, base.pricing.cdfPerUsd, 100, 100_000),
      promotion: {
        enabled: cleanBool(promo.enabled, base.pricing.promotion.enabled),
        percent: cleanInt(promo.percent, base.pricing.promotion.percent, 0, 90),
        label: cleanText(promo.label, base.pricing.promotion.label, 60),
        endsAt: promo.endsAt === undefined ? base.pricing.promotion.endsAt : cleanDate(promo.endsAt),
      },
    },
    features,
    maintenance: {
      enabled: cleanBool(m.enabled, base.maintenance.enabled),
      message: cleanText(m.message, base.maintenance.message, 300) || DEFAULT_SITE_SETTINGS.maintenance.message,
    },
    contact: {
      supportEmail: c.supportEmail === undefined ? base.contact.supportEmail : cleanEmail(c.supportEmail, base.contact.supportEmail),
      supportWhatsapp: c.supportWhatsapp === undefined
        ? base.contact.supportWhatsapp
        : cleanText(c.supportWhatsapp, "", 20).replace(/\D/g, "").slice(0, 15),
      facebookUrl: c.facebookUrl === undefined ? base.contact.facebookUrl : cleanLink(c.facebookUrl),
      instagramUrl: c.instagramUrl === undefined ? base.contact.instagramUrl : cleanLink(c.instagramUrl),
      tiktokUrl: c.tiktokUrl === undefined ? base.contact.tiktokUrl : cleanLink(c.tiktokUrl),
    },
  };
}

/** Réduction active en ce moment (0 si aucune). */
export function getActivePromotionPercent(settings: SiteSettings, now = Date.now()): number {
  const promo = settings.pricing.promotion;
  if (!promo.enabled || promo.percent <= 0) return 0;
  if (promo.endsAt && new Date(promo.endsAt).getTime() <= now) return 0;
  return promo.percent;
}
