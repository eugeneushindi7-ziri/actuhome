import { NextResponse } from "next/server";
import {
  checkAccountAccess,
  checkLoginRateLimit,
  clearFailedLogins,
  createSessionForUser,
  isSameOriginRequest,
  recordFailedLogin,
  sanitizeUser,
  verifyPassword,
} from "@/lib/auth";
import { validateLoginInput } from "@/lib/auth-input-validation";
import { pgRepo } from "@/lib/postgres-db";

const INVALID_CREDENTIALS =
  "Identifiant ou mot de passe incorrect. Veuillez réessayer.";

function getClientAddress(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateLoginInput(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;

    if (input.demoUserId) {
      return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    const cleanIdentifier = input.identifier;
    const cleanPassword = input.password;

    const credentialKey = cleanIdentifier.includes("@")
      ? cleanIdentifier.toLowerCase()
      : cleanIdentifier.replace(/\D/g, "");
    const clientAddress = getClientAddress(req);
    const [accountLimit, addressLimit] = await Promise.all([
      checkLoginRateLimit(credentialKey),
      clientAddress === "unknown"
        ? Promise.resolve({ allowed: true } as { allowed: boolean; waitSec?: number })
        : checkLoginRateLimit(`ip:${clientAddress}`),
    ]);
    if (!accountLimit.allowed || !addressLimit.allowed) {
      const waitSec = Math.max(
        accountLimit.waitSec ?? 0,
        addressLimit.waitSec ?? 0
      );
      return NextResponse.json(
        {
          error: `Trop de tentatives. Réessayez dans ${waitSec} secondes.`,
        },
        { status: 429 }
      );
    }

    const user = await pgRepo.findUserByIdentifier(cleanIdentifier);
    const validPassword =
      user?.passwordHash && verifyPassword(cleanPassword, user.passwordHash);

    if (!user || !validPassword) {
      await recordFailedLogin(credentialKey);
      if (clientAddress !== "unknown") {
        await recordFailedLogin(`ip:${clientAddress}`);
      }
      return NextResponse.json({ error: INVALID_CREDENTIALS }, { status: 401 });
    }

    const identityVerified = user.emailVerified || user.whatsappVerified;
    if (!identityVerified) {
      return NextResponse.json(
        { error: "Identifiant ou mot de passe incorrect. Veuillez réessayer." },
        { status: 401 }
      );
    }

    const access = await checkAccountAccess(user);
    if (!access.ok) {
      return NextResponse.json({ error: access.message }, { status: 403 });
    }
    const agency = await pgRepo.findAgencyByOwnerId(user.id);

    await clearFailedLogins(credentialKey);

    if (input.guestFavorites && input.guestFavorites.length > 0) {
      await pgRepo.mergeGuestFavorites(
        user.id,
        input.guestFavorites
      );
    }

    await createSessionForUser(user.id, "email", input.remember);
    const hydrated = (await pgRepo.findUserById(user.id)) ?? user;
    return NextResponse.json({
      user: sanitizeUser(hydrated),
      agency,
    });
  } catch (error) {
    console.error("Échec du traitement de la connexion ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de la connexion. Veuillez réessayer." },
      { status: 500 }
    );
  }
}
