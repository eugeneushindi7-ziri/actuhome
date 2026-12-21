import { describe, expect, it } from "vitest";
import { validateReviewPatch } from "./review-validation";
import { validateStoryPatch } from "./story-validation";
import { DEFAULT_PREFERENCES, normalizePreferences } from "./preferences";

describe("validateStoryPatch", () => {
  it("accepte un texte, une étiquette connue et un bien facultatif", () => {
    expect(validateStoryPatch({ caption: "  Visite  ", tag: "Nouveauté", propertyId: "" })).toEqual({
      ok: true,
      value: { caption: "Visite", tag: "Nouveauté", propertyId: null },
    });
    expect(validateStoryPatch({ caption: "Visite", tag: "Exclusivité", propertyId: "p1" })).toMatchObject({
      ok: true,
      value: { propertyId: "p1" },
    });
  });

  it("refuse texte vide ou trop long et étiquette inconnue", () => {
    expect(validateStoryPatch({ caption: "", tag: "Nouveauté" }).ok).toBe(false);
    expect(validateStoryPatch({ caption: "x".repeat(221), tag: "Nouveauté" }).ok).toBe(false);
    expect(validateStoryPatch({ caption: "ok", tag: "Promo" }).ok).toBe(false);
    expect(validateStoryPatch(null).ok).toBe(false);
  });
});

describe("validateReviewPatch", () => {
  it("accepte une note entière de 1 à 5 avec commentaire", () => {
    expect(validateReviewPatch({ rating: 4, comment: " Bien " })).toEqual({ ok: true, value: { rating: 4, comment: "Bien" } });
  });

  it("refuse note hors bornes, décimale ou commentaire vide", () => {
    expect(validateReviewPatch({ rating: 0, comment: "x" }).ok).toBe(false);
    expect(validateReviewPatch({ rating: 6, comment: "x" }).ok).toBe(false);
    expect(validateReviewPatch({ rating: 3.5, comment: "x" }).ok).toBe(false);
    expect(validateReviewPatch({ rating: 3, comment: "   " }).ok).toBe(false);
    expect(validateReviewPatch({ rating: 3, comment: "x".repeat(1501) }).ok).toBe(false);
  });
});

describe("normalizePreferences", () => {
  it("garde les valeurs valides et remplace les autres par défaut", () => {
    expect(normalizePreferences({ theme: "dark", accent: "violet", textSize: "large", motion: "reduced", city: "Goma", currency: "CDF" })).toEqual({
      theme: "light",
      accent: "violet",
      textSize: "large",
      motion: "reduced",
      city: "Goma",
      currency: "CDF",
    });
    expect(normalizePreferences({ theme: "neon", accent: 3, city: 12, currency: "EUR" })).toEqual(DEFAULT_PREFERENCES);
    expect(normalizePreferences(null)).toEqual(DEFAULT_PREFERENCES);
  });
});
