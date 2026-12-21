import {
  DRC_CURRENCIES,
  DEFAULT_CURRENCY,
  DEFAULT_CITY,
  getCityCoordinates,
} from "./rdc";
import { isCoordinateInDrc } from "./drc-geometry";
import type {
  PricePeriod,
  Property,
  PropertyType,
  TransactionType,
} from "../types/actuhome";

const TRANSACTION_TYPES = new Set<TransactionType>([
  "vente",
  "location",
  "colocation",
  "terrain",
]);
const PROPERTY_TYPES = new Set<PropertyType>([
  "maison",
  "appartement",
  "studio",
  "bureau",
  "terrain",
]);
const PRICE_PERIODS = new Set<PricePeriod>(["total", "mois", "jour"]);
const MAX_IMAGE_LENGTH = 2_000_000;

export type NewPropertyInput = Pick<
  Property,
  | "agencyId"
  | "title"
  | "description"
  | "transactionType"
  | "propertyType"
  | "price"
  | "currency"
  | "pricePeriod"
  | "surfaceM2"
  | "rooms"
  | "bedrooms"
  | "bathrooms"
  | "city"
  | "neighborhood"
  | "addressHint"
  | "latitude"
  | "longitude"
  | "images"
  | "videoUrl"
  | "reelCaption"
  | "features"
>;

export type PropertyValidationResult =
  | { ok: true; value: NewPropertyInput }
  | { ok: false; error: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(
  value: unknown,
  name: string,
  maximumLength: number,
  required = false
): string | undefined {
  if (value === undefined || value === null) {
    return required ? "" : undefined;
  }
  if (typeof value !== "string") {
    throw new Error(`${name} doit être du texte.`);
  }
  const text = value.trim();
  if (text.length > maximumLength) {
    throw new Error(`${name} dépasse la longueur autorisée.`);
  }
  if (required && !text) {
    throw new Error(`${name} est requis.`);
  }
  return text || undefined;
}

function readNumber(
  value: unknown,
  name: string,
  minimum: number,
  maximum: number,
  defaultValue?: number,
  integer = true
): number {
  if (value === undefined || value === null || value === "") {
    if (defaultValue !== undefined) return defaultValue;
    throw new Error(`${name} est requis.`);
  }
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (integer && !Number.isInteger(value)) ||
    value < minimum ||
    value > maximum
  ) {
    throw new Error(`${name} doit être une valeur valide.`);
  }
  return value;
}

function isAllowedImage(value: string): boolean {
  if (value.length > MAX_IMAGE_LENGTH) return false;
  if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    return true;
  }
  if (/^\/api\/media\/[0-9a-f-]{36}$/i.test(value)) {
    return true;
  }
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      url.href.length <= 2048
    );
  } catch {
    return false;
  }
}

type ParseOptions = { requireDescription?: boolean };

function parseProperty(input: unknown, _options: ParseOptions = {}): NewPropertyInput {
  if (!isRecord(input)) {
    throw new Error("Les données du bien sont invalides.");
  }

  const agencyId = readText(input.agencyId, "Le profil vendeur", 100, true)!;
  const title = readText(input.title, "Le titre", 140, true)!;
  const rawDescription = readText(input.description, "La description", 5000);
  const description = rawDescription ?? "Bien publié sur ActuHome.";
  const transactionType =
    input.transactionType === undefined ? "vente" : input.transactionType;
  const propertyType =
    input.propertyType === undefined ? "maison" : input.propertyType;
  if (
    typeof transactionType !== "string" ||
    !TRANSACTION_TYPES.has(transactionType as TransactionType)
  ) {
    throw new Error("Le type de transaction est invalide.");
  }
  if (
    typeof propertyType !== "string" ||
    !PROPERTY_TYPES.has(propertyType as PropertyType)
  ) {
    throw new Error("Le type de bien est invalide.");
  }

  const price = readNumber(
    input.price,
    "Le prix",
    1,
    Number.MAX_SAFE_INTEGER
  );
  // Surface facultative : 0 signifie « non renseignée ».
  const surfaceM2 =
    input.surfaceM2 === undefined || input.surfaceM2 === null || input.surfaceM2 === 0
      ? 0
      : readNumber(input.surfaceM2, "La surface", 1, 100_000);
  const rooms = readNumber(input.rooms, "Le nombre de pièces", 1, 100, 1);
  const bedrooms = readNumber(
    input.bedrooms,
    "Le nombre de chambres",
    0,
    100,
    0
  );
  const bathrooms = readNumber(
    input.bathrooms,
    "Le nombre de salles de bains",
    0,
    100,
    1
  );

  const currency =
    input.currency === undefined ? DEFAULT_CURRENCY : input.currency;
  if (
    typeof currency !== "string" ||
    !DRC_CURRENCIES.some((item) => item.code === currency)
  ) {
    throw new Error("La devise doit être USD ou CDF.");
  }

  const defaultPricePeriod =
    transactionType === "location" || transactionType === "colocation"
      ? "mois"
      : "total";
  const pricePeriod =
    input.pricePeriod === undefined ? defaultPricePeriod : input.pricePeriod;
  if (
    typeof pricePeriod !== "string" ||
    !PRICE_PERIODS.has(pricePeriod as PricePeriod)
  ) {
    throw new Error("La période du prix est invalide.");
  }

  const city = readText(input.city, "La ville", 80, true)!;
  const neighborhood = readText(input.neighborhood, "Le quartier", 120) ?? "";
  const hasLatitude = input.latitude !== undefined && input.latitude !== null;
  const hasLongitude = input.longitude !== undefined && input.longitude !== null;
  if (hasLatitude !== hasLongitude) {
    throw new Error("La latitude et la longitude doivent être fournies ensemble.");
  }
  const cityCoordinates = getCityCoordinates(city || DEFAULT_CITY);
  const latitude = hasLatitude
    ? readNumber(input.latitude, "La latitude", -90, 90, undefined, false)
    : cityCoordinates.lat;
  const longitude = hasLongitude
    ? readNumber(input.longitude, "La longitude", -180, 180, undefined, false)
    : cityCoordinates.lng;
  if (!isCoordinateInDrc(latitude, longitude)) {
    throw new Error(
      "L’emplacement du bien doit être situé en République démocratique du Congo."
    );
  }

  const addressHint = readText(input.addressHint, "L’adresse indicative", 200);
  const videoUrl = readText(input.videoUrl, "L’URL vidéo", 2048);
  if (videoUrl) {
    try {
      const url = new URL(videoUrl);
      if (url.protocol !== "https:" || url.username || url.password) {
        throw new Error();
      }
    } catch {
      throw new Error("L’URL vidéo doit être une adresse HTTPS valide.");
    }
  }
  const reelCaption = readText(input.reelCaption, "La légende vidéo", 300);

  let images: string[];
  if (
    input.images === undefined ||
    input.images === null ||
    (Array.isArray(input.images) && input.images.length === 0)
  ) {
    // Pas de photo de démonstration : l'interface affiche un visuel neutre.
    images = [];
  } else if (
    Array.isArray(input.images) &&
    input.images.length > 0 &&
    input.images.length <= 10 &&
    input.images.every(
      (image) => typeof image === "string" && isAllowedImage(image.trim())
    )
  ) {
    images = input.images.map((image) => (image as string).trim());
  } else {
    throw new Error(
      "Ajoutez au maximum 10 images HTTPS ou JPEG, PNG et WebP valides."
    );
  }

  let features: string[];
  if (input.features === undefined || input.features === null) {
    features = [];
  } else if (
    Array.isArray(input.features) &&
    input.features.length <= 20 &&
    input.features.every(
      (feature) =>
        typeof feature === "string" &&
        feature.trim().length > 0 &&
        feature.trim().length <= 80
    )
  ) {
    features = input.features.map((feature) => feature.trim());
  } else {
    throw new Error("La liste des équipements est invalide.");
  }

  return {
    agencyId,
    title,
    description,
    transactionType: transactionType as TransactionType,
    propertyType: propertyType as PropertyType,
    price,
    currency,
    pricePeriod: pricePeriod as PricePeriod,
    surfaceM2,
    rooms,
    bedrooms,
    bathrooms,
    city,
    neighborhood,
    ...(addressHint ? { addressHint } : {}),
    latitude,
    longitude,
    images,
    ...(videoUrl ? { videoUrl } : {}),
    ...(reelCaption ? { reelCaption } : {}),
    features,
  };
}

/**
 * Valide et normalise les données d'une annonce immobilière (création ou modification).
 * La description est libre (0 à 5 000 caractères).
 */
export function validateNewProperty(
  input: unknown,
  options: ParseOptions = {}
): PropertyValidationResult {
  try {
    return { ok: true, value: parseProperty(input, options) };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Les données du bien sont invalides.",
    };
  }
}
