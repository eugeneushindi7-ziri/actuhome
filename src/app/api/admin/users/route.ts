import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { listUsersForAdmin, type AdminUserFilter } from "@/lib/admin-repo";

export const dynamic = "force-dynamic";

const FILTERS: AdminUserFilter[] = ["all", "client", "seller", "agency", "suspended", "badge", "optout"];

export async function GET(req: Request) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const url = new URL(req.url);
  const filter = (url.searchParams.get("filter") || "all") as AdminUserFilter;
  try {
    const result = await listUsersForAdmin({
      query: url.searchParams.get("q") || "",
      filter: FILTERS.includes(filter) ? filter : "all",
      page: Number(url.searchParams.get("page") || 0) || 0,
      pageSize: Number(url.searchParams.get("pageSize") || 20) || 20,
    });
    return NextResponse.json(result, { headers: NO_STORE });
  } catch (error) {
    console.error("Liste des utilisateurs indisponible.", error);
    return NextResponse.json({ error: "Liste des utilisateurs indisponible." }, { status: 500 });
  }
}
