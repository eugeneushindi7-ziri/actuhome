import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: 403 });
  }
  try {
    const summary = await pgRepo.getRevenueSummary();
    return NextResponse.json(summary, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Échec du calcul des revenus ActuHome.", error);
    return NextResponse.json({ error: "Revenus indisponibles." }, { status: 500 });
  }
}
