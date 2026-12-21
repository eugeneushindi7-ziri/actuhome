import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  checkAccountAccess,
  createAppHandoffCode,
  createSessionForUser,
  getSafeRedirectPath,
  isDirectGoogleOAuthConfigured,
} from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { DEFAULT_CITY } from "@/lib/rdc";
import { UserProfile } from "@/types/actuhome";
import { getSiteSettings } from "@/lib/admin-repo";
import { APP_GOOGLE_COOKIE, appAuthReturnResponse } from "@/lib/app-auth-return";
import { GOOGLE_RETURN_HOST_COOKIE, SITE_HOSTS } from "@/lib/site-url";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const cookieStore = await cookies();
  const savedState = cookieStore.get("actuhome_google_state")?.value;
  const requestedNext = cookieStore.get("actuhome_google_next")?.value;
  cookieStore.delete("actuhome_google_state");
  cookieStore.delete("actuhome_google_next");
  const appMode = cookieStore.get(APP_GOOGLE_COOKIE)?.value === "1";
  cookieStore.delete(APP_GOOGLE_COOKIE);
  // Connexion commencée sur une autre adresse ActuHome (ex. actuhome.com) : on y ramène l'utilisateur.
  const savedReturnHost = cookieStore.get(GOOGLE_RETURN_HOST_COOKIE)?.value;
  cookieStore.delete(GOOGLE_RETURN_HOST_COOKIE);
  const returnOrigin =
    savedReturnHost && SITE_HOSTS.has(savedReturnHost) && savedReturnHost !== url.hostname
      ? `https://${savedReturnHost}`
      : url.origin;
  // Depuis l'application Android, les erreurs sont aussi renvoyées vers l'application.
  const fail = (code: string) =>
    appMode
      ? appAuthReturnResponse({ error: code })
      : NextResponse.redirect(new URL(`/connexion?error=${code}`, returnOrigin));

  if (
    !isDirectGoogleOAuthConfigured() ||
    !code ||
    !state ||
    state !== savedState
  ) {
    return fail("google_oauth");
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${url.origin}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return fail("google_token");
    }

    const userRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );
    const gUser = await userRes.json();
    if (!gUser.email || gUser.email_verified !== true) {
      return fail("google_email");
    }

    const cleanEmail = String(gUser.email).toLowerCase();
    const fullName = String(gUser.name || cleanEmail.split("@")[0]);
    const avatarUrl = gUser.picture
      ? String(gUser.picture)
      : `https://ui-avatars.com/api/?name=${encodeURIComponent(
          fullName
        )}&background=1877F2&color=fff`;

    let user = await pgRepo.findUserByEmail(cleanEmail);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        email: cleanEmail,
        fullName,
        avatarUrl,
        phoneWhatsapp: "",
        whatsappVerified: false,
        role: "client",
        city: DEFAULT_CITY,
        authProvider: "google",
        googleSub: gUser.sub ? String(gUser.sub) : undefined,
        emailVerified: true,
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      } satisfies UserProfile;
      if (!(await getSiteSettings()).features.registrationsOpen) {
        return fail("registrations_closed");
      }
      await pgRepo.insertUser(user);
    } else {
      await pgRepo.linkGoogleToUser(
        user.id,
        gUser.sub ? String(gUser.sub) : undefined,
        avatarUrl
      );
    }

    const access = await checkAccountAccess(user);
    if (!access.ok) {
      return fail("suspended");
    }

    const requestedPath = getSafeRedirectPath(requestedNext);
    const next =
      user.onboardingCompleted === false
        ? `/onboarding${
            requestedPath
              ? `?redirectTo=${encodeURIComponent(requestedPath)}`
              : ""
          }`
        : requestedPath ??
          (user.role === "agency" || user.role === "seller"
            ? "/vendeur"
            : "/");
    if (appMode) {
      return appAuthReturnResponse({ code: await createAppHandoffCode(user.id), next });
    }
    if (returnOrigin !== url.origin) {
      const handoff = new URL("/api/auth/google/app-handoff", returnOrigin);
      handoff.searchParams.set("code", await createAppHandoffCode(user.id));
      handoff.searchParams.set("next", next);
      return NextResponse.redirect(handoff);
    }
    await createSessionForUser(user.id, "google");
    return NextResponse.redirect(new URL(next, url.origin));
  } catch {
    return fail("google_fail");
  }
}
