import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { runNewsCollection } from "@/lib/news/collector";
import { refreshNewsPages } from "@/lib/news/refresh";

export const maxDuration = 300;

/** Lancer une collecte tout de suite (toutes les sources, ou une seule). */
export async function POST(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => ({}))) as { sourceId?: unknown };
  const sourceId = typeof body.sourceId === "string" ? body.sourceId : undefined;
  const report = await runNewsCollection({ trigger: "admin", sourceId, force: true, budgetMs: 240_000 });
  await recordAdminAction({ adminId: auth.admin.id, action: "news_run", targetLabel: sourceId ?? "toutes les sources", details: { runId: report.runId } });
  if ((report.sources.some((s) => s.published > 0) || (report.backlog?.published ?? 0) > 0 || (report.imagesCopied ?? 0) > 0)) refreshNewsPages();
  return NextResponse.json(report);
}
