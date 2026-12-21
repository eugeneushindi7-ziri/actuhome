import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getSafeRedirectPath,
  isDirectGoogleOAuthConfigured,
} from "@/lib/auth";
import { APP_GOOGLE_COOKIE, appAuthReturnResponse } from "@/lib/app-auth-return";
import { GOOGLE_OAUTH_ORIGIN, GOOGLE_RETURN_HOST_COOKIE, SITE_HOSTS } from "@/lib/site-url";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!isDirectGoogleOAuthConfigured()) {
    if (url.searchParams.get("app") === "1") return appAuthReturnResponse({ error: "google_unconfigured" });
    return NextResponse.redirect(
      new URL("/connexion?error=google_unconfigured", url.origin)
    );
  }

  // Depuis actuhome.com : la connexion passe par l'adresse enregistrée chez Google, puis revient ici.
  if (process.env.NODE_ENV === "production" && SITE_HOSTS.has(url.hostname) && url.origin !== GOOGLE_OAUTH_ORIGIN) {
    const target = new URL("/api/auth/google/oauth", GOOGLE_OAUTH_ORIGIN);
    url.searchParams.forEach((value, key) => {
      if (key !== "return_host") target.searchParams.set(key, value);
    });
    target.searchParams.set("return_host", url.hostname);
    return NextResponse.redirect(target);
  }

  const state = crypto.randomBytes(16).toString("hex");
  const next = getSafeRedirectPath(url.searchParams.get("next"));
  const cookieStore = await cookies();
  const returnHost = url.searchParams.get("return_host");
  if (returnHost && SITE_HOSTS.has(returnHost) && returnHost !== url.hostname) {
    cookieStore.set(GOOGLE_RETURN_HOST_COOKIE, returnHost, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
  } else {
    cookieStore.delete(GOOGLE_RETURN_HOST_COOKIE);
  }
  cookieStore.set("actuhome_google_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  // Lancée depuis l'application Android (onglet Chrome) : le retour se fera vers l'application.
  if (url.searchParams.get("app") === "1") {
    cookieStore.set(APP_GOOGLE_COOKIE, "1", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
  } else {
    cookieStore.delete(APP_GOOGLE_COOKIE);
  }
  if (next) {
    cookieStore.set("actuhome_google_next", next, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 600,
    });
  }

  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
}
