import type { Story, StoryTag } from "../types/actuhome";

const STORY_TAGS = new Set<StoryTag>([
  "Visite rapide",
  "Baisse de prix",
  "Exclusivité",
  "Nouveauté",
]);
const MAX_MEDIA_LENGTH = 2_000_000;

export type NewStoryInput = Pick<
  Story,
  "agencyId" | "propertyId" | "mediaUrl" | "mediaType" | "caption" | "tag"
>;

export type StoryValidationResult =
  | { ok: true; value: NewStoryInput }
  | { ok: false; error: string };

function isHttpsUrl(value: string): boolean {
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

function isInlineImage(value: string): boolean {
  return (
    /^\/api\/media\/[0-9a-f-]{36}$/i.test(value) ||
    (value.length <= MAX_MEDIA_LENGTH &&
      /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value))
  );
}

export function validateNewStory(input: unknown): StoryValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Données de story invalides." };
  }
  const body = input as Record<string, unknown>;
  const agencyId =
    typeof body.agencyId === "string" ? body.agencyId.trim() : "";
  const propertyId =
    typeof body.propertyId === "string" ? body.propertyId.trim() : "";
  const caption = typeof body.caption === "string" ? body.caption.trim() : "";
  const mediaUrl = typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : "";
  const mediaType = body.mediaType === undefined ? "image" : body.mediaType;
  const tag = body.tag === undefined ? "Visite rapide" : body.tag;

  if (!agencyId || agencyId.length > 100) {
    return { ok: false, error: "Le profil vendeur est requis." };
  }
  if (body.propertyId !== undefined && typeof body.propertyId !== "string") {
    return { ok: false, error: "Le bien associé est invalide." };
  }
  if (propertyId.length > 120) {
    return { ok: false, error: "Le bien associé est invalide." };
  }
  if (!caption || caption.length > 220) {
    return {
      ok: false,
      error: "Le texte de la story doit contenir au maximum 220 caractères.",
    };
  }
  if (
    mediaType !== "image" &&
    mediaType !== "video"
  ) {
    return { ok: false, error: "Le type de média est invalide." };
  }
  if (typeof body.mediaUrl !== "string" || !mediaUrl) {
    return { ok: false, error: "Le média de la story est requis." };
  }
  if (
    (mediaType === "image" &&
      !isHttpsUrl(mediaUrl) &&
      !isInlineImage(mediaUrl)) ||
    (mediaType === "video" && !isHttpsUrl(mediaUrl))
  ) {
    return {
      ok: false,
      error: "Utilisez une image HTTPS/JPEG/PNG/WebP ou une vidéo HTTPS valide.",
    };
  }
  if (typeof tag !== "string" || !STORY_TAGS.has(tag as StoryTag)) {
    return { ok: false, error: "Le thème de la story est invalide." };
  }

  return {
    ok: true,
    value: {
      agencyId,
      ...(propertyId ? { propertyId } : {}),
      mediaUrl,
      mediaType,
      caption,
      tag: tag as StoryTag,
    },
  };
}

export type StoryPatch = { caption: string; tag: StoryTag; propertyId: string | null };

/** Valide une modification de story : texte, étiquette, bien associé (facultatif). */
export function validateStoryPatch(
  input: unknown
): { ok: true; value: StoryPatch } | { ok: false; error: string } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Données de story invalides." };
  }
  const body = input as Record<string, unknown>;
  const caption = typeof body.caption === "string" ? body.caption.trim() : "";
  if (!caption || caption.length > 220) {
    return { ok: false, error: "Le texte de la story doit contenir entre 1 et 220 caractères." };
  }
  if (typeof body.tag !== "string" || !STORY_TAGS.has(body.tag as StoryTag)) {
    return { ok: false, error: "Étiquette de story invalide." };
  }
  let propertyId: string | null = null;
  if (body.propertyId !== undefined && body.propertyId !== null && body.propertyId !== "") {
    if (typeof body.propertyId !== "string" || body.propertyId.trim().length > 120) {
      return { ok: false, error: "Le bien associé est invalide." };
    }
    propertyId = body.propertyId.trim();
  }
  return { ok: true, value: { caption, tag: body.tag as StoryTag, propertyId } };
}
