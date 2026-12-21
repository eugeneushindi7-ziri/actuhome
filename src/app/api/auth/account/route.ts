import { NextResponse } from "next/server";
import {
  clearSessionCookie,
  getSessionUser,
  isSameOriginRequest,
  verifyPassword,
} from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

const CONFIRMATION_WORD = "SUPPRIMER";

export async function DELETE(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour supprimer votre compte." }, { status: 401 });
  }
  if (user.role === "admin") {
    return NextResponse.json(
      { error: "Un compte administrateur ne peut pas être supprimé depuis cette page." },
      { status: 403 }
    );
  }
  const body = (await req.json().catch(() => ({}))) as {
    password?: unknown;
    confirmation?: unknown;
  };
  if (body.confirmation !== CONFIRMATION_WORD) {
    return NextResponse.json(
      { error: `Tapez ${CONFIRMATION_WORD} pour confirmer la suppression.` },
      { status: 400 }
    );
  }
  if (user.passwordHash) {
    if (typeof body.password !== "string" || !verifyPassword(body.password, user.passwordHash)) {
      return NextResponse.json({ error: "Mot de passe incorrect." }, { status: 401 });
    }
  }
  try {
    await pgRepo.deleteUserById(user.id);
  } catch (error) {
    console.error("Échec de suppression d’un compte ActuHome.", error);
    return NextResponse.json(
      { error: "La suppression du compte a échoué. Réessayez ou contactez l’assistance." },
      { status: 500 }
    );
  }
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
