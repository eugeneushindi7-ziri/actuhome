import { NextResponse } from "next/server";
import {
  getSessionContext,
  hashPassword,
  isSameOriginRequest,
  sanitizeUser,
  verifyPassword,
} from "@/lib/auth";
import { validateProfileUpdateInput } from "@/lib/auth-input-validation";
import { pgRepo } from "@/lib/postgres-db";

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json(
        { error: "Session expirée. Veuillez vous reconnecter." },
        { status: 401 }
      );
    }
    const userId = session.userId;

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateProfileUpdateInput(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;
    const currentUser = await pgRepo.findUserById(userId);
    if (!currentUser) {
      return NextResponse.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    let passwordHash: string | undefined;
    if (input.newPassword && currentUser.passwordHash) {
      // Un mot de passe existant doit être confirmé avant d'être remplacé.
      const currentPassword =
        typeof (body as Record<string, unknown>).currentPassword === "string"
          ? ((body as Record<string, unknown>).currentPassword as string)
          : "";
      if (!currentPassword || !verifyPassword(currentPassword, currentUser.passwordHash)) {
        return NextResponse.json(
          { error: "Le mot de passe actuel est incorrect." },
          { status: 400 }
        );
      }
    }
    if (input.newPassword) {
      passwordHash = hashPassword(input.newPassword);
    }

    const cleanPhone = input.phoneWhatsapp;

    const updated = await pgRepo.updateUserProfile(userId, {
      fullName: input.fullName,
      city: input.city,
      phoneWhatsapp: cleanPhone,
      whatsappVerified:
        typeof cleanPhone === "string"
          ? cleanPhone === currentUser.phoneWhatsapp
            ? currentUser.whatsappVerified
            : false
          : undefined,
      passwordHash,
      revokeOtherSessionsTokenHash: passwordHash
        ? session.tokenHash
        : undefined,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }

    return NextResponse.json({ user: sanitizeUser(updated) });
  } catch (error) {
    console.error("Échec de la mise à jour du profil ActuHome.", error);
    return NextResponse.json(
      { error: "Impossible de mettre à jour le profil." },
      { status: 500 }
    );
  }
}
