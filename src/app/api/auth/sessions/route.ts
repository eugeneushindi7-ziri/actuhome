import { NextResponse } from "next/server";
import { getSessionContext, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function GET() {
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ sessions: [] });
  }
  const sessions = await pgRepo.listUserSessions(ctx.userId, ctx.tokenHash);
  return NextResponse.json({ sessions });
}

export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const ctx = await getSessionContext();
  if (!ctx) {
    return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  }
  await pgRepo.revokeOtherSessions(ctx.userId, ctx.tokenHash);
  const sessions = await pgRepo.listUserSessions(ctx.userId, ctx.tokenHash);
  return NextResponse.json({ ok: true, sessions });
}
