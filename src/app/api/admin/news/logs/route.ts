import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { listFetchLogs } from "@/lib/news/repo";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const onlyErrors = new URL(req.url).searchParams.get("errors") === "1";
  return NextResponse.json({ logs: await listFetchLogs(150, onlyErrors) }, { headers: NO_STORE });
}
