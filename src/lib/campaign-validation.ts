import type {
  CampaignObjective,
  PaymentMethod,
  PropertyType,
} from "../types/actuhome";

const propertyTypes: PropertyType[] = [
  "maison",
  "appartement",
  "studio",
  "bureau",
  "terrain",
];

function isPropertyType(value: unknown): value is PropertyType {
  return (
    typeof value === "string" &&
    propertyTypes.some((propertyType) => propertyType === value)
  );
}

export type NewCampaignInput = {
  agencyId: string;
  targetType: "property" | "story";
  propertyId?: string;
  storyId?: string;
  objective: CampaignObjective;
  targetCity: string;
  targetPropertyType: PropertyType | "all";
  budgetTier: string;
  durationDays: 3 | 7 | 14;
  budgetAmount: number;
  paymentMethod: PaymentMethod;
  paymentOperator?: string;
};

export type CampaignValidationResult =
  | { ok: true; value: NewCampaignInput }
  | { ok: false; error: string };

export function validateNewCampaign(input: unknown): CampaignValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Paramètres de campagne invalides." };
  }
  const body = input as Record<string, unknown>;
  const agencyId =
    typeof body.agencyId === "string" ? body.agencyId.trim() : "";
  const targetType = body.targetType;
  const propertyId =
    typeof body.propertyId === "string" ? body.propertyId.trim() : undefined;
  const storyId =
    typeof body.storyId === "string" ? body.storyId.trim() : undefined;
  const objective =
    body.objective === undefined ? "whatsapp_clicks" : body.objective;
  const targetCity =
    body.targetCity === undefined
      ? "Toutes les villes"
      : typeof body.targetCity === "string"
      ? body.targetCity.trim()
      : "";
  const targetPropertyType =
    body.targetPropertyType === undefined ? "all" : body.targetPropertyType;
  const budgetTier =
    body.budgetTier === undefined
      ? "Tous budgets"
      : typeof body.budgetTier === "string"
      ? body.budgetTier.trim()
      : "";
  const durationDays = body.durationDays;
  const budgetAmount = body.budgetAmount;
  const paymentMethod =
    body.paymentMethod === undefined ? "mobile_money" : body.paymentMethod;
  const paymentOperator =
    body.paymentOperator === undefined
      ? undefined
      : typeof body.paymentOperator === "string"
      ? body.paymentOperator.trim()
      : null;

  if (!agencyId || agencyId.length > 128) {
    return { ok: false, error: "Le profil vendeur de la campagne est invalide." };
  }
  if (targetType !== "property" && targetType !== "story") {
    return { ok: false, error: "La cible de campagne est invalide." };
  }
  if (targetType === "property" && (!propertyId || propertyId.length > 128)) {
    return { ok: false, error: "Un bien valide est requis pour cette campagne." };
  }
  if (targetType === "story" && (!storyId || storyId.length > 128)) {
    return { ok: false, error: "Une story valide est requise pour cette campagne." };
  }
  if (
    (targetType === "property" && body.storyId !== undefined) ||
    (targetType === "story" && body.propertyId !== undefined)
  ) {
    return {
      ok: false,
      error: "La campagne ne peut cibler qu’un seul type de contenu.",
    };
  }
  if (
    (body.propertyId !== undefined &&
      (!propertyId || propertyId.length > 128)) ||
    (body.storyId !== undefined && (!storyId || storyId.length > 128))
  ) {
    return { ok: false, error: "La cible de campagne est invalide." };
  }
  if (
    objective !== "views" &&
    objective !== "whatsapp_clicks"
  ) {
    return { ok: false, error: "L’objectif de campagne est invalide." };
  }
  if (!targetCity || targetCity.length > 80) {
    return { ok: false, error: "La ville cible doit contenir 1 à 80 caractères." };
  }
  if (
    targetPropertyType !== "all" &&
    !isPropertyType(targetPropertyType)
  ) {
    return { ok: false, error: "Le type de bien ciblé est invalide." };
  }
  if (!budgetTier || budgetTier.length > 80) {
    return { ok: false, error: "La tranche de budget est invalide." };
  }
  if (durationDays !== 3 && durationDays !== 7 && durationDays !== 14) {
    return { ok: false, error: "La durée de campagne est invalide." };
  }
  if (
    typeof budgetAmount !== "number" ||
    !Number.isSafeInteger(budgetAmount) ||
    budgetAmount <= 0
  ) {
    return {
      ok: false,
      error: "Le budget de campagne doit être un nombre entier positif valide.",
    };
  }
  if (paymentMethod !== "mobile_money" && paymentMethod !== "card") {
    return { ok: false, error: "Le moyen de paiement sélectionné est invalide." };
  }
  if (paymentOperator === null || (paymentOperator && paymentOperator.length > 40)) {
    return { ok: false, error: "L’opérateur de paiement est invalide." };
  }

  return {
    ok: true,
    value: {
      agencyId,
      targetType,
      propertyId,
      storyId,
      objective,
      targetCity,
      targetPropertyType,
      budgetTier,
      durationDays,
      budgetAmount,
      paymentMethod,
      paymentOperator,
    },
  };
}

export function validateCampaignStatusUpdate(input: unknown):
  | { ok: true; id: string; status: "active" | "paused" | "ended" }
  | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Paramètres de campagne invalides." };
  }
  const body = input as Record<string, unknown>;
  const id = typeof body.id === "string" ? body.id.trim() : "";
  const status = body.status;
  if (!id || id.length > 128) {
    return { ok: false, error: "L’identifiant de campagne est invalide." };
  }
  if (status !== "active" && status !== "paused" && status !== "ended") {
    return { ok: false, error: "Le statut de campagne est invalide." };
  }
  return { ok: true, id, status };
}
