import { NextResponse } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const { propertyId } = await req.json();
    if (!propertyId) {
      return NextResponse.json({ error: "propertyId requis" }, { status: 400 });
    }
    const sessionUserId = await getSessionUserId();
    if (!sessionUserId) {
      return NextResponse.json({ error: "Connectez-vous pour enregistrer vos favoris." }, { status: 401 });
    }
    const favorites = await pgRepo.toggleFavorite(sessionUserId, propertyId);
    return NextResponse.json({ favorites });
  } catch {
    return NextResponse.json({ error: "Erreur favoris" }, { status: 500 });
  }
}
