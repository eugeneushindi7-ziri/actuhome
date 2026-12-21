import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest, sanitizeUser } from "@/lib/auth";
import { isOwnedBlobUrl } from "@/lib/blob-storage";
import { pgRepo } from "@/lib/postgres-db";

export const dynamic = "force-dynamic";

const DATA_IMAGE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
const MAX_INLINE_LENGTH = 2_000_000;

/** Change ou retire la photo de profil / la photo de couverture de l'utilisateur connecté. */
export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Session expirée. Reconnectez-vous." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  const target = body.target;
  if (target !== "avatar" && target !== "cover") {
    return NextResponse.json({ error: "Type de photo invalide." }, { status: 400 });
  }
  const url = body.url === null ? null : typeof body.url === "string" ? body.url.trim() : undefined;
  if (url === undefined) {
    return NextResponse.json({ error: "Photo manquante." }, { status: 400 });
  }
  if (
    url !== null &&
    !isOwnedBlobUrl(url, user.id) &&
    !(url.length <= MAX_INLINE_LENGTH && DATA_IMAGE.test(url))
  ) {
    return NextResponse.json({ error: "Cette image n’est pas acceptée." }, { status: 400 });
  }

  try {
    const result = await pgRepo.updateProfileMedia(user.id, target, url);
    if (!result.user) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }
    return NextResponse.json({ user: sanitizeUser(result.user), agency: result.agency });
  } catch (error) {
    console.error("Mise à jour de la photo impossible.", error);
    return NextResponse.json({ error: "Impossible d’enregistrer la photo." }, { status: 500 });
  }
}
