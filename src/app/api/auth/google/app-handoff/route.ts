import { NextResponse } from "next/server";
import { consumeAppHandoffCode, createSessionForUser, getSafeRedirectPath } from "@/lib/auth";

/**
 * Appelée par l'application Android (dans sa WebView) au retour de la connexion Google :
 * échange le code à usage unique contre la session de l'application.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const userId = await consumeAppHandoffCode(url.searchParams.get("code") ?? "");
  if (!userId) {
    return NextResponse.redirect(new URL("/connexion?error=google_app_expired", url.origin));
  }
  await createSessionForUser(userId, "google");
  const next = getSafeRedirectPath(url.searchParams.get("next")) ?? "/";
  const response = NextResponse.redirect(new URL(next, url.origin));
  response.headers.set("Cache-Control", "no-store");
  return response;
}
