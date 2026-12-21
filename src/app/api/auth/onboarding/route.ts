import { after, NextResponse } from "next/server";
import { sendWelcomeEmailOnce } from "@/lib/welcome-email";
import {
  getSessionUserId,
  isSameOriginRequest,
  sanitizeUser,
} from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import {
  OnboardingDraft,
  SavedOnboardingDraft,
} from "@/types/onboarding";

const MAX_BODY_BYTES = 900_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string" || value.length > maxLength) return null;
  return value.trim();
}

function stringList(value: unknown, maxItems: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const items = value.map((item) => text(item, 80));
  if (items.some((item) => item === null)) return null;
  return items as string[];
}

function parseDraft(value: unknown): OnboardingDraft | null {
  if (!isRecord(value)) return null;
  const role =
    value.role === "client" ||
    value.role === "seller" ||
    value.role === "agency"
      ? value.role
      : value.role === null
        ? null
        : undefined;
  const clientIntent =
    value.clientIntent === "buy" ||
    value.clientIntent === "rent" ||
    value.clientIntent === "both"
      ? value.clientIntent
      : undefined;
  const clientPropertyTypes = stringList(value.clientPropertyTypes, 12);
  const specialties = stringList(value.specialties, 12);
  const neighborhoods = stringList(value.neighborhoods, 12);
  const propertyTypes = stringList(value.propertyTypes, 12);
  const fields = {
    clientCity: text(value.clientCity, 100),
    displayName: text(value.displayName, 120),
    agencyName: text(value.agencyName, 120),
    city: text(value.city, 100),
    avatarDataUrl: text(value.avatarDataUrl, 400_000),
    logoDataUrl: text(value.logoDataUrl, 400_000),
    bio: text(value.bio, 200),
    whatsappNumber: text(value.whatsappNumber, 30),
    availabilityFrom: text(value.availabilityFrom, 5),
    availabilityTo: text(value.availabilityTo, 5),
    physicalAddress: text(value.physicalAddress, 200),
    registrationNumber: text(value.registrationNumber, 100),
    badgeDocumentId: text(value.badgeDocumentId, 100),
    badgeDocumentName: text(value.badgeDocumentName, 180),
    availabilityDays: stringList(value.availabilityDays, 7),
  };
  if (
    role === undefined ||
    clientIntent === undefined ||
    !clientPropertyTypes ||
    !specialties ||
    !neighborhoods ||
    !propertyTypes ||
    Object.values(fields).some((field) => field === null)
  ) {
    return null;
  }
  const imagePattern = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  if (
    (fields.avatarDataUrl && !imagePattern.test(fields.avatarDataUrl)) ||
    (fields.logoDataUrl && !imagePattern.test(fields.logoDataUrl))
  ) {
    return null;
  }
  if (
    typeof value.acceptedCharter !== "boolean" ||
    typeof value.badgeDeferred !== "boolean"
  ) return null;
  return {
    role,
    clientIntent,
    clientPropertyTypes,
    specialties,
    neighborhoods,
    propertyTypes,
    availabilityDays: fields.availabilityDays as string[],
    acceptedCharter: value.acceptedCharter,
    clientCity: fields.clientCity as string,
    displayName: fields.displayName as string,
    agencyName: fields.agencyName as string,
    city: fields.city as string,
    avatarDataUrl: fields.avatarDataUrl as string,
    logoDataUrl: fields.logoDataUrl as string,
    bio: fields.bio as string,
    whatsappNumber: fields.whatsappNumber as string,
    availabilityFrom: fields.availabilityFrom as string,
    availabilityTo: fields.availabilityTo as string,
    physicalAddress: fields.physicalAddress as string,
    registrationNumber: fields.registrationNumber as string,
    badgeDocumentId: fields.badgeDocumentId as string,
    badgeDocumentName: fields.badgeDocumentName as string,
    badgeDeferred: value.badgeDeferred,
  };
}

async function readJson(req: Request): Promise<unknown> {
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    throw new Error("REQUEST_TOO_LARGE");
  }
  return JSON.parse(raw);
}

function isValidForCompletion(draft: OnboardingDraft): string | null {
  if (!draft.role) return "Choisissez votre profil pour continuer.";
  if (draft.role === "client") {
    if (draft.clientCity.length < 2) {
      return "Indiquez la ville dans laquelle vous recherchez un bien.";
    }
    if (draft.clientPropertyTypes.length === 0) {
      return "Choisissez au moins un type de bien recherché.";
    }
    return null;
  }

  const professionalName =
    draft.role === "agency" ? draft.agencyName : draft.displayName;
  if (professionalName.length < 2 || draft.city.length < 2) {
    return "Renseignez votre nom professionnel et votre ville.";
  }
  const phone = draft.whatsappNumber.replace(/\D/g, "");
  if (phone.length < 8 || phone.length > 15) {
    return "Veuillez entrer un numéro WhatsApp valide.";
  }
  if (draft.propertyTypes.length === 0) {
    return "Choisissez au moins un type de bien proposé.";
  }
  if (!draft.acceptedCharter) {
    return "Vous devez accepter la Charte qualité ActuHome.";
  }
  return null;
}

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Session expirée." }, { status: 401 });
    }
    const state = await pgRepo.getOnboardingState(userId);
    if (!state) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }
    return NextResponse.json(state);
  } catch (error) {
    console.error("Échec du chargement du brouillon d'onboarding.", error);
    return NextResponse.json(
      { error: "Impossible de charger votre progression." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Session expirée." }, { status: 401 });
    }
    const body = await readJson(req);
    if (!isRecord(body) || !Number.isInteger(body.currentStep)) {
      return NextResponse.json({ error: "Brouillon invalide." }, { status: 400 });
    }
    const draft = parseDraft(body.draft);
    if (!draft || (body.currentStep as number) < 0 || (body.currentStep as number) > 4) {
      return NextResponse.json({ error: "Brouillon invalide." }, { status: 400 });
    }
    const savedDraft: SavedOnboardingDraft = {
      draft,
      currentStep: body.currentStep as number,
      savedAt: Date.now(),
    };
    const saved = await pgRepo.saveOnboardingDraft(userId, savedDraft);
    if (!saved) {
      return NextResponse.json(
        { error: "Cet onboarding est déjà terminé." },
        { status: 409 }
      );
    }
    return NextResponse.json({ savedAt: savedDraft.savedAt });
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_TOO_LARGE") {
      return NextResponse.json({ error: "Brouillon trop volumineux." }, { status: 413 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Requête JSON invalide." }, { status: 400 });
    }
    console.error("Échec de la sauvegarde du brouillon d'onboarding.", error);
    return NextResponse.json(
      { error: "Impossible d'enregistrer votre progression." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Session expirée." }, { status: 401 });
    }
    const body = await readJson(req);
    const draft = isRecord(body) ? parseDraft(body.draft) : null;
    if (!draft) {
      return NextResponse.json({ error: "Informations d'onboarding invalides." }, { status: 400 });
    }
    const validationMessage = isValidForCompletion(draft);
    if (validationMessage) {
      return NextResponse.json({ error: validationMessage }, { status: 400 });
    }
    const completed = await pgRepo.completeOnboarding(userId, draft);
    // Inscription terminée : mail de bienvenue envoyé après la réponse (une seule fois par compte).
    after(() => sendWelcomeEmailOnce(completed.user));
    return NextResponse.json({
      user: sanitizeUser(completed.user),
      agency: completed.agency,
      destination:
        draft.role === "client" ? "/" : "/vendeur",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_TOO_LARGE") {
      return NextResponse.json({ error: "Requête trop volumineuse." }, { status: 413 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Requête JSON invalide." }, { status: 400 });
    }
    if (error instanceof Error && error.message === "Cet onboarding est déjà terminé.") {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Échec de la finalisation de l'onboarding.", error);
    return NextResponse.json(
      { error: "Impossible d'activer votre espace pour le moment." },
      { status: 500 }
    );
  }
}
