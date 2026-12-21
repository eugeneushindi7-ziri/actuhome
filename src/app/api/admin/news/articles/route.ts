import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { listArticlesForAdmin, type NewsStatus } from "@/lib/news/repo";

export const dynamic = "force-dynamic";

const STATUSES = new Set(["all", "pending", "published", "unpublished", "rejected", "discarded"]);

export async function GET(req: Request) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const params = new URL(req.url).searchParams;
  const status = params.get("status") ?? "pending";
  try {
    const result = await listArticlesForAdmin({
      status: (STATUSES.has(status) ? status : "pending") as NewsStatus | "all",
      q: params.get("q") ?? undefined,
      sourceId: params.get("source") || undefined,
      page: Number(params.get("page") ?? 1) || 1,
      pageSize: 20,
    });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error("Actualités : liste indisponible.", error);
    return NextResponse.json({ error: "Liste indisponible." }, { status: 500 });
  }
}
