import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SITE_SETTINGS, normalizeSiteSettings } from "./site-settings";
import { getOfferAmountMinor, getPromotionPercent } from "./monetization";
import { getOwnerAdminEmail, isOwnerAdminEmail } from "./owner-admin";

describe("normalizeSiteSettings", () => {
  it("retombe sur les valeurs par défaut pour une saisie vide ou invalide", () => {
    expect(normalizeSiteSettings(null)).toEqual(DEFAULT_SITE_SETTINGS);
    expect(normalizeSiteSettings("n'importe quoi")).toEqual(DEFAULT_SITE_SETTINGS);
  });

  it("borne les prix, le taux et la réduction", () => {
    const settings = normalizeSiteSettings({
      pricing: {
        pricesUsdCents: { badge_blue: 1, premium: 9_999_999 },
        cdfPerUsd: 5,
        promotion: { enabled: true, percent: 150, endsAt: "pas une date" },
      },
    });
    expect(settings.pricing.pricesUsdCents.badge_blue).toBe(50);
    expect(settings.pricing.pricesUsdCents.premium).toBe(100_000);
    expect(settings.pricing.cdfPerUsd).toBe(100);
    expect(settings.pricing.promotion.percent).toBe(90);
    expect(settings.pricing.promotion.endsAt).toBe("");
  });

  it("refuse les liens dangereux et garde les liens internes ou https", () => {
    const settings = normalizeSiteSettings({
      announcement: { linkUrl: "javascript:alert(1)" },
      contact: { facebookUrl: "http://facebook.com/x", instagramUrl: "https://instagram.com/actuhome" },
    });
    expect(settings.announcement.linkUrl).toBe("");
    expect(settings.contact.facebookUrl).toBe("");
    expect(settings.contact.instagramUrl).toBe("https://instagram.com/actuhome");
    expect(normalizeSiteSettings({ announcement: { linkUrl: "/tarifs" } }).announcement.linkUrl).toBe("/tarifs");
    expect(normalizeSiteSettings({ announcement: { linkUrl: "//evil.com" } }).announcement.linkUrl).toBe("");
  });

  it("garde toujours au moins un moyen de paiement", () => {
    const settings = normalizeSiteSettings({ features: { mobileMoneyEnabled: false, cardPaymentsEnabled: false } });
    expect(settings.features.mobileMoneyEnabled).toBe(true);
  });

  it("conserve les valeurs précédentes pour les champs non envoyés", () => {
    const base = normalizeSiteSettings({ contact: { supportWhatsapp: "243812345678" } });
    const next = normalizeSiteSettings({ home: { heroTitle: "Bienvenue" } }, base);
    expect(next.contact.supportWhatsapp).toBe("243812345678");
    expect(next.home.heroTitle).toBe("Bienvenue");
  });
});

describe("prix configurables", () => {
  const pricing = {
    ...DEFAULT_SITE_SETTINGS.pricing,
    pricesUsdCents: { ...DEFAULT_SITE_SETTINGS.pricing.pricesUsdCents, badge_blue: 500 },
    cdfPerUsd: 2800,
  };

  it("utilise le prix et le taux définis par l'administrateur", () => {
    expect(getOfferAmountMinor("badge_blue", "USD", pricing)).toBe(500);
    // 5 $ × 2 800 = 14 000 FC → en centimes
    expect(getOfferAmountMinor("badge_blue", "CDF", pricing)).toBe(1_400_000);
  });

  it("applique la promotion active, avec un minimum de 0,50 $", () => {
    const promo = { ...pricing, promotion: { enabled: true, percent: 20, label: "", endsAt: "" } };
    expect(getOfferAmountMinor("badge_blue", "USD", promo)).toBe(400);
    const deep = { ...pricing, promotion: { enabled: true, percent: 90, label: "", endsAt: "" } };
    expect(getOfferAmountMinor("boost_3d", "USD", deep)).toBe(50);
  });

  it("ignore une promotion expirée", () => {
    const expired = {
      ...pricing,
      promotion: { enabled: true, percent: 50, label: "", endsAt: new Date(Date.now() - 1000).toISOString() },
    };
    expect(getPromotionPercent(expired)).toBe(0);
    expect(getOfferAmountMinor("badge_blue", "USD", expired)).toBe(500);
  });

  it("garde les prix historiques sans réglages", () => {
    expect(getOfferAmountMinor("badge_blue", "USD")).toBe(300);
  });
});

describe("administrateur unique", () => {
  const previous = process.env.ACTUHOME_ADMIN_EMAIL;
  afterEach(() => {
    if (previous === undefined) delete process.env.ACTUHOME_ADMIN_EMAIL;
    else process.env.ACTUHOME_ADMIN_EMAIL = previous;
  });

  it("reconnaît uniquement le compte propriétaire, sans tenir compte de la casse", () => {
    delete process.env.ACTUHOME_ADMIN_EMAIL;
    expect(getOwnerAdminEmail()).toBe("actuhome@gmail.com");
    expect(isOwnerAdminEmail("ActuHome@Gmail.com")).toBe(true);
    expect(isOwnerAdminEmail("autre@gmail.com")).toBe(false);
    expect(isOwnerAdminEmail("")).toBe(false);
  });

  it("ignore une variable d'environnement mal formée", () => {
    process.env.ACTUHOME_ADMIN_EMAIL = "pas-un-email";
    expect(getOwnerAdminEmail()).toBe("actuhome@gmail.com");
  });
});
