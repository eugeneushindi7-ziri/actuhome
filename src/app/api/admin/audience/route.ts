import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getAudienceSummary } from "@/lib/audience-repo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const days = Number(new URL(req.url).searchParams.get("days") ?? 30);
  try {
    const summary = await getAudienceSummary(Number.isFinite(days) ? days : 30);
    return NextResponse.json(summary, { headers: NO_STORE });
  } catch (error) {
    console.error("Statistiques d'audience indisponibles.", error);
    return NextResponse.json({ error: "Statistiques d'audience indisponibles." }, { status: 500 });
  }
}
