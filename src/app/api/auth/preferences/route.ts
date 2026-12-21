import { NextResponse } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { setMarketingOptOut } from "@/lib/admin-repo";

export const dynamic = "force-dynamic";

/** Préférences e-mail de l'utilisateur connecté (actualités et offres). */
export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const body = (await req.json().catch(() => ({}))) as { marketingOptIn?: unknown };
  if (typeof body.marketingOptIn !== "boolean") {
    return NextResponse.json({ error: "Préférence invalide." }, { status: 400 });
  }
  await setMarketingOptOut(userId, !body.marketingOptIn);
  return NextResponse.json({ ok: true, marketingOptIn: body.marketingOptIn });
}
