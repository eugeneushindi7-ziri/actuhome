import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user || (user.role !== "seller" && user.role !== "agency")) {
    return NextResponse.json({ error: "Accès réservé aux comptes vendeurs." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  if (
    !body ||
    typeof body !== "object" ||
    typeof (body as Record<string, unknown>).propertyId !== "string" ||
    !(body as Record<string, string>).propertyId.trim() ||
    (body as Record<string, string>).propertyId.length > 128
  ) {
    return NextResponse.json({ error: "Annonce cible invalide." }, { status: 400 });
  }
  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (!agency) {
    return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 404 });
  }
  if (!(await pgRepo.hasActivePremiumSubscription(agency.id))) {
    return NextResponse.json({ error: "Un abonnement Premium actif est requis." }, { status: 403 });
  }
  const moved = await pgRepo.movePremiumBoost(
    agency.id,
    (body as Record<string, string>).propertyId.trim()
  );
  if (!moved) {
    return NextResponse.json(
      { error: "Annonce cible invalide, ou le boost actuel ne peut pas encore être déplacé." },
      { status: 409 }
    );
  }
  return NextResponse.json({ moved: true });
}
