import { NextResponse } from "next/server";
import { clearSessionCookie, isSameOriginRequest } from "@/lib/auth";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
