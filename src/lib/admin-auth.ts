import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { isOwnerAdminEmail } from "@/lib/owner-admin";
import type { UserProfile } from "@/types/actuhome";

/**
 * Accès réservé au seul compte administrateur (ACTUHOME_ADMIN_EMAIL).
 * Le rôle ET l'adresse e-mail sont vérifiés : un rôle « admin » posé à la main
 * sur un autre compte ne donne aucun accès.
 */
export async function requireOwnerAdmin(
  req?: Request
): Promise<{ admin: UserProfile; response?: undefined } | { admin?: undefined; response: NextResponse }> {
  if (req && req.method !== "GET" && !isSameOriginRequest(req)) {
    return { response: NextResponse.json({ error: "Requête non autorisée." }, { status: 403 }) };
  }
  const user = await getSessionUser();
  if (!user) {
    return { response: NextResponse.json({ error: "Connexion requise." }, { status: 401 }) };
  }
  if (user.role !== "admin" || !isOwnerAdminEmail(user.email)) {
    return { response: NextResponse.json({ error: "Accès réservé à l'administrateur." }, { status: 403 }) };
  }
  return { admin: user };
}

export const NO_STORE = { "Cache-Control": "no-store" };
