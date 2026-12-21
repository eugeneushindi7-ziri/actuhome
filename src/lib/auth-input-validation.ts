import type { UserRole } from "../types/actuhome";

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

export type LoginInput = {
  identifier: string;
  password: string;
  demoUserId?: string;
  guestFavorites?: string[];
  remember: boolean;
};

export type RegistrationInput = {
  email: string;
  fullName: string;
  password: string;
  role: UserRole;
  city: string;
  phoneWhatsapp: string;
  agencyName?: string;
  neighborhood?: string;
};

export type ProfileUpdateInput = {
  fullName?: string;
  city?: string;
  phoneWhatsapp?: string;
  newPassword?: string;
};

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === "object" && !Array.isArray(input);
}

export function validateLoginInput(input: unknown): ValidationResult<LoginInput> {
  if (!isRecord(input)) {
    return { ok: false, error: "Données de connexion invalides." };
  }
  const demoUserId =
    input.demoUserId === undefined
      ? undefined
      : typeof input.demoUserId === "string"
      ? input.demoUserId.trim()
      : null;
  if (demoUserId === null || (demoUserId !== undefined && (!demoUserId || demoUserId.length > 128))) {
    return { ok: false, error: "Données de connexion invalides." };
  }

  const identifierValue = input.identifier ?? input.email;
  const identifier =
    typeof identifierValue === "string" ? identifierValue.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (
    (identifierValue !== undefined &&
      (typeof identifierValue !== "string" || identifier.length > 254)) ||
    (input.password !== undefined &&
      (typeof input.password !== "string" || password.length > 256))
  ) {
    return { ok: false, error: "Identifiant ou mot de passe invalide." };
  }
  if (!demoUserId && (!identifier || !password)) {
    return { ok: false, error: "Identifiant ou mot de passe invalide." };
  }

  const guestFavorites = Array.isArray(input.guestFavorites)
    ? input.guestFavorites
        .filter(
          (favorite): favorite is string =>
            typeof favorite === "string" && favorite.length > 0 && favorite.length <= 128
        )
        .slice(0, 100)
    : undefined;

  return {
    ok: true,
    value: {
      identifier,
      password,
      demoUserId,
      guestFavorites,
      remember: input.remember === true,
    },
  };
}

export function validateRegistrationInput(
  input: unknown
): ValidationResult<RegistrationInput> {
  if (!isRecord(input)) {
    return { ok: false, error: "Données d’inscription invalides." };
  }
  const email =
    typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const password = typeof input.password === "string" ? input.password : "";
  const role = input.role === undefined ? "client" : input.role;
  const city = typeof input.city === "string" ? input.city.trim() : "";
  const phoneWhatsapp =
    typeof input.phoneWhatsapp === "string"
      ? input.phoneWhatsapp.replace(/\D/g, "")
      : "";
  const agencyName =
    input.agencyName === undefined
      ? undefined
      : typeof input.agencyName === "string"
      ? input.agencyName.trim()
      : null;
  const neighborhood =
    input.neighborhood === undefined
      ? undefined
      : typeof input.neighborhood === "string"
      ? input.neighborhood.trim()
      : null;

  if (
    typeof input.email !== "string" ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    return { ok: false, error: "Veuillez saisir une adresse e-mail valide." };
  }
  if (!fullName || fullName.length > 100) {
    return { ok: false, error: "Le nom doit contenir 1 à 100 caractères." };
  }
  if (
    typeof input.password !== "string" ||
    password.length < 10 ||
    password.length > 256
  ) {
    return {
      ok: false,
      error: "Le mot de passe doit contenir entre 10 et 256 caractères.",
    };
  }

  if (role !== "client" && role !== "seller" && role !== "agency") {
    return { ok: false, error: "Le type de compte sélectionné est invalide." };
  }
  if (input.city !== undefined && typeof input.city !== "string") {
    return { ok: false, error: "La ville doit être du texte." };
  }
  if (city.length > 80) {
    return { ok: false, error: "La ville ne peut pas dépasser 80 caractères." };
  }
  if (
    input.phoneWhatsapp !== undefined &&
    typeof input.phoneWhatsapp !== "string"
  ) {
    return { ok: false, error: "Le numéro WhatsApp doit être du texte." };
  }
  if (
    input.phoneWhatsapp !== undefined &&
    (phoneWhatsapp.length < 8 || phoneWhatsapp.length > 15)
  ) {
    return { ok: false, error: "Veuillez saisir un numéro WhatsApp valide." };
  }
  if (
    agencyName === null ||
    (agencyName !== undefined && (!agencyName || agencyName.length > 100))
  ) {
    return { ok: false, error: "Le nom professionnel doit contenir 1 à 100 caractères." };
  }
  if (
    neighborhood === null ||
    (neighborhood !== undefined && neighborhood.length > 120)
  ) {
    return { ok: false, error: "Le quartier ne peut pas dépasser 120 caractères." };
  }
  if (
    role !== "client" &&
    (!agencyName || !city || phoneWhatsapp.length < 8 || phoneWhatsapp.length > 15)
  ) {
    return {
      ok: false,
      error: "Renseignez le nom professionnel, la ville et un numéro WhatsApp valide.",
    };
  }

  return {
    ok: true,
    value: {
      email,
      fullName,
      password,
      role,
      city,
      phoneWhatsapp,
      agencyName: agencyName || undefined,
      neighborhood: neighborhood || undefined,
    },
  };
}

export function validateProfileUpdateInput(
  input: unknown
): ValidationResult<ProfileUpdateInput> {
  if (!isRecord(input)) {
    return { ok: false, error: "Données de profil invalides." };
  }

  let fullName: string | undefined;
  if (input.fullName !== undefined) {
    if (typeof input.fullName !== "string") {
      return { ok: false, error: "Le nom doit être du texte." };
    }
    fullName = input.fullName.trim();
    if (!fullName || fullName.length > 100) {
      return { ok: false, error: "Le nom doit contenir 1 à 100 caractères." };
    }
  }

  let city: string | undefined;
  if (input.city !== undefined) {
    if (typeof input.city !== "string") {
      return { ok: false, error: "La ville doit être du texte." };
    }
    city = input.city.trim();
    if (!city || city.length > 80) {
      return { ok: false, error: "La ville doit contenir 1 à 80 caractères." };
    }
  }

  let phoneWhatsapp: string | undefined;
  if (input.phoneWhatsapp !== undefined) {
    if (typeof input.phoneWhatsapp !== "string") {
      return { ok: false, error: "Le numéro WhatsApp doit être du texte." };
    }
    const rawPhone = input.phoneWhatsapp.trim();
    phoneWhatsapp = rawPhone.replace(/\D/g, "");
    if (rawPhone && (phoneWhatsapp.length < 8 || phoneWhatsapp.length > 15)) {
      return { ok: false, error: "Veuillez saisir un numéro WhatsApp valide." };
    }
  }

  let newPassword: string | undefined;
  if (input.newPassword !== undefined && input.newPassword !== "") {
    if (
      typeof input.newPassword !== "string" ||
      input.newPassword.length < 10 ||
      input.newPassword.length > 256
    ) {
      return {
        ok: false,
        error: "Le mot de passe doit contenir entre 10 et 256 caractères.",
      };
    }
    newPassword = input.newPassword;
  }

  if (
    fullName === undefined &&
    city === undefined &&
    phoneWhatsapp === undefined &&
    newPassword === undefined
  ) {
    return { ok: false, error: "Aucune modification de profil à enregistrer." };
  }

  return {
    ok: true,
    value: { fullName, city, phoneWhatsapp, newPassword },
  };
}


