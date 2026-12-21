import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || (user.role !== "seller" && user.role !== "agency")) {
    return NextResponse.json({ error: "Accès réservé aux comptes vendeurs." }, { status: 403 });
  }
  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (!agency) {
    return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 404 });
  }
  if (!(await pgRepo.hasActivePremiumSubscription(agency.id))) {
    return NextResponse.json({ error: "Un abonnement Premium actif est requis." }, { status: 403 });
  }
  const requestedDays = Number(new URL(req.url).searchParams.get("days") || "30");
  const days = [7, 30, 90].includes(requestedDays) ? requestedDays : 30;
  const analytics = await pgRepo.getPremiumAnalytics(agency.id, days);
  return NextResponse.json({ days, analytics });
}
