import crypto from "crypto";
import { NextResponse } from "next/server";
import { checkAccountAccess,
  createSessionForUser, getSafeRedirectPath } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { DEFAULT_CITY } from "@/lib/rdc";
import { supabase } from "@/lib/supabase";
import { UserProfile } from "@/types/actuhome";
import { getSiteSettings } from "@/lib/admin-repo";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next") || "/";
  let signedInUser: UserProfile | null = null;

  if (supabase && code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error && data.user?.email) {
      const email = data.user.email.toLowerCase();
      const fullName =
        (data.user.user_metadata?.full_name as string) ||
        (data.user.user_metadata?.name as string) ||
        email.split("@")[0];
      const avatarUrl =
        (data.user.user_metadata?.avatar_url as string) ||
        `https://ui-avatars.com/api/?name=${encodeURIComponent(
          fullName
        )}&background=1877F2&color=fff`;

      let existing = await pgRepo.findUserByEmail(email);
      if (!existing) {
        const created: UserProfile = {
          id: crypto.randomUUID(),
          email,
          fullName,
          avatarUrl,
          phoneWhatsapp: "",
          whatsappVerified: false,
          role: "client",
          city: DEFAULT_CITY,
          authProvider: "google",
          googleSub: data.user.id,
          emailVerified: true,
          onboardingCompleted: false,
          createdAt: new Date().toISOString(),
        };
        if (!(await getSiteSettings()).features.registrationsOpen) {
          return NextResponse.redirect(new URL("/connexion?error=registrations_closed", url.origin));
        }
        await pgRepo.insertUser(created);
        existing = created;
      } else {
        await pgRepo.linkGoogleToUser(existing.id, data.user.id, avatarUrl);
      }
      const access = await checkAccountAccess(existing);
      if (!access.ok) {
        return NextResponse.redirect(
          new URL("/connexion?error=suspended", url.origin)
        );
      }
      await createSessionForUser(existing.id, "google");
      signedInUser = existing;
    }
  }

  const requestedPath = getSafeRedirectPath(next);
  const target =
    signedInUser?.onboardingCompleted === false
      ? `/onboarding${
          requestedPath
            ? `?redirectTo=${encodeURIComponent(requestedPath)}`
            : ""
        }`
      : requestedPath ??
        (signedInUser?.role === "agency" || signedInUser?.role === "seller"
          ? "/vendeur"
          : "/");
  return NextResponse.redirect(new URL(target, url.origin));
}
