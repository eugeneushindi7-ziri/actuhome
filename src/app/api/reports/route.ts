import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { PropertyReport } from "@/types/actuhome";
import { validateNewReport } from "@/lib/report-validation";
import { validateReportModeration } from "@/lib/admin-moderation-validation";

export async function GET() {
  const user = await getSessionUser();
  if (user?.role !== "admin") {
    return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: user ? 403 : 401 });
  }
  const reports = await pgRepo.listReports();
  return NextResponse.json({ reports });
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateNewReport(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;

    const property = await pgRepo.findPropertyById(input.propertyId);
    if (!property || property.agencyId !== input.agencyId) {
      return NextResponse.json(
        { error: "Le bien signalé ne correspond pas à ce profil vendeur." },
        { status: 400 }
      );
    }

    const report: PropertyReport = {
      id: crypto.randomUUID(),
      ...input,
      status: "open",
      createdAt: new Date().toISOString(),
    };

    await pgRepo.insertReport(report);
    return NextResponse.json({ report }, { status: 201 });
  } catch (error) {
    console.error("Échec de création d’un signalement ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors du signalement." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Connectez-vous pour modérer les signalements." }, { status: 401 });
    }
    if (user.role !== "admin") {
      return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: 403 });
    }
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateReportModeration(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    await pgRepo.moderateReport(validation.value.id, validation.value.action);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Échec de modération du signalement ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de la modération." },
      { status: 500 }
    );
  }
}
