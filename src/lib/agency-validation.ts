import type { Agency } from "../types/actuhome";

export type NewAgencyInput = Pick<
  Agency,
  "name" | "accountType" | "city" | "neighborhood" | "whatsappNumber" | "bio"
>;

export type AgencyValidationResult =
  | { ok: true; value: NewAgencyInput }
  | { ok: false; error: string };

export function validateNewAgency(input: unknown): AgencyValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Données du profil vendeur invalides." };
  }
  const body = input as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const city = typeof body.city === "string" ? body.city.trim() : "";
  const neighborhood =
    body.neighborhood === undefined
      ? "Centre"
      : typeof body.neighborhood === "string"
      ? body.neighborhood.trim()
      : "";
  const rawPhone =
    typeof body.whatsappNumber === "string" ? body.whatsappNumber.trim() : "";
  const whatsappNumber = rawPhone.replace(/\D/g, "");
  const bio =
    body.bio === undefined
      ? undefined
      : typeof body.bio === "string"
      ? body.bio.trim()
      : null;
  const accountType =
    body.accountType === undefined ? "individual" : body.accountType;

  if (!name || name.length > 100) {
    return { ok: false, error: "Le nom du profil doit contenir 1 à 100 caractères." };
  }
  if (!city || city.length > 80) {
    return { ok: false, error: "La ville doit contenir 1 à 80 caractères." };
  }
  if (!neighborhood || neighborhood.length > 120) {
    return { ok: false, error: "Le quartier doit contenir 1 à 120 caractères." };
  }
  if (typeof body.whatsappNumber !== "string" || whatsappNumber.length < 8 || whatsappNumber.length > 15) {
    return { ok: false, error: "Veuillez saisir un numéro WhatsApp valide." };
  }
  if (
    typeof accountType !== "string" ||
    (accountType !== "agency" && accountType !== "individual")
  ) {
    return { ok: false, error: "Le type de profil vendeur est invalide." };
  }
  if (bio === null || (bio && bio.length > 1000)) {
    return { ok: false, error: "La présentation ne peut pas dépasser 1 000 caractères." };
  }

  return {
    ok: true,
    value: {
      name,
      city,
      neighborhood,
      whatsappNumber,
      accountType,
      bio: bio || "Nouveau compte vendeur ActuHome.",
    },
  };
}
