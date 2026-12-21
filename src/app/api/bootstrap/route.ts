import { NextResponse } from "next/server";
import {
  getSessionUserId,
  isSameOriginRequest,
  isDirectGoogleOAuthConfigured,
  sanitizeUser,
} from "@/lib/auth";
import { isWhatsAppOtpRequired } from "@/lib/auth-delivery";
import { pgRepo } from "@/lib/postgres-db";
import { getSiteSettings } from "@/lib/admin-repo";
import { getActiveStories, readDatabase } from "@/lib/server-store";
import { isDemoDataEnabled } from "@/lib/runtime-policy";

export async function GET() {
  try {
    const sessionUserId = await getSessionUserId();
    const db = await readDatabase(sessionUserId);
    const activeStories = getActiveStories(db);

    const rawUser = sessionUserId
      ? await pgRepo.findUserById(sessionUserId)
      : null;
    const currentUser = rawUser ? sanitizeUser(rawUser) : null;
    const currentUserAgency = currentUser
      ? await pgRepo.findAgencyByOwnerId(currentUser.id)
      : null;

    const isAdmin = currentUser?.role === "admin";
    const agencies = db.agencies.map((agency) =>
      isAdmin || agency.ownerId === currentUser?.id
        ? agency
        : { ...agency, ownerId: "" }
    );

    return NextResponse.json({
      ...db,
      agencies,
      users:
        process.env.NODE_ENV === "development"
          ? db.users.map(sanitizeUser)
          : [],
      stories: activeStories,
      expiredStoriesCount: db.stories.length - activeStories.length,
      currentUser,
      currentUserAgency,
      googleOAuthDirect: isDirectGoogleOAuthConfigured(),
      whatsappOtpRequired: isWhatsAppOtpRequired(),
      settings: await getSiteSettings(),
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erreur de connexion à PostgreSQL.",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  if (body?.action === "reset") {
    if (!isDemoDataEnabled()) {
      return NextResponse.json(
        { error: "La réinitialisation est réservée à la démo locale." },
        { status: 403 }
      );
    }
    const userId = await getSessionUserId();
    const user = userId ? await pgRepo.findUserById(userId) : null;
    if (user?.role !== "admin") {
      return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: 403 });
    }
    try {
      const fresh = await pgRepo.resetAll();
      return NextResponse.json({
        ok: true,
        db: { ...fresh, users: fresh.users.map(sanitizeUser) },
      });
    } catch (error) {
      console.error("Échec de la réinitialisation des données de démonstration.", error);
      return NextResponse.json(
        { error: "La réinitialisation de la démo a échoué." },
        { status: 500 }
      );
    }
  }
  return NextResponse.json({ error: "Action non reconnue" }, { status: 400 });
}
