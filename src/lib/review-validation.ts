export type ReviewPatch = { rating: number; comment: string };

/** Note entière de 1 à 5 et commentaire de 1 à 1 500 caractères. */
export function validateReviewPatch(
  input: unknown
): { ok: true; value: ReviewPatch } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Données d'avis invalides." };
  }
  const body = input as Record<string, unknown>;
  const rating = Number(body.rating);
  const comment = typeof body.comment === "string" ? body.comment.trim() : "";
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, error: "Choisissez une note de 1 à 5 étoiles." };
  }
  if (!comment || comment.length > 1500) {
    return { ok: false, error: "Le commentaire doit contenir entre 1 et 1 500 caractères." };
  }
  return { ok: true, value: { rating, comment } };
}
