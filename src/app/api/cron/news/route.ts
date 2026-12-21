import { NextResponse } from "next/server";
import { isCronAuthorized } from "@/lib/cron-auth";
import { runNewsCollection } from "@/lib/news/collector";
import { refreshNewsPages } from "@/lib/news/refresh";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Collecte planifiée des actualités (Vercel Cron, ou un planificateur externe muni de CRON_SECRET). */
export async function GET(req: Request) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ error: "Exécution non autorisée." }, { status: 401 });
  }
  try {
    const report = await runNewsCollection({ trigger: "cron", budgetMs: 270_000 });
    if ((report.sources.some((s) => s.published > 0) || (report.backlog?.published ?? 0) > 0 || (report.imagesCopied ?? 0) > 0)) refreshNewsPages();
    return NextResponse.json(report);
  } catch (error) {
    console.error("Collecte planifiée des actualités en échec.", error);
    return NextResponse.json({ error: "Collecte en échec." }, { status: 500 });
  }
}
