import { NextResponse } from "next/server";
import { setMarketingOptOut } from "@/lib/admin-repo";
import { verifyUnsubscribeToken } from "@/lib/app-emails";

export const dynamic = "force-dynamic";

async function handle(req: Request, optOut: boolean) {
  const url = new URL(req.url);
  let userId = url.searchParams.get("u") || "";
  let token = url.searchParams.get("t") || "";
  let resubscribe = false;
  if (req.method === "POST" && req.headers.get("content-type")?.includes("application/json")) {
    const body = (await req.json().catch(() => ({}))) as { u?: string; t?: string; resubscribe?: boolean };
    userId = body.u || userId;
    token = body.t || token;
    resubscribe = body.resubscribe === true;
  }
  if (!verifyUnsubscribeToken(userId, token)) {
    return NextResponse.json({ error: "Lien de désabonnement invalide." }, { status: 400 });
  }
  const done = await setMarketingOptOut(userId, resubscribe ? false : optOut);
  if (!done) return NextResponse.json({ error: "Compte introuvable." }, { status: 404 });
  return NextResponse.json({ ok: true, subscribed: resubscribe });
}

/** Désabonnement « en un clic » (RFC 8058) déclenché par Gmail et les autres messageries. */
export async function POST(req: Request) {
  return handle(req, true);
}

/** Lien ouvert dans un navigateur : renvoie vers la page de confirmation. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const target = new URL("/desabonnement", url.origin);
  target.searchParams.set("u", url.searchParams.get("u") || "");
  target.searchParams.set("t", url.searchParams.get("t") || "");
  return NextResponse.redirect(target);
}
