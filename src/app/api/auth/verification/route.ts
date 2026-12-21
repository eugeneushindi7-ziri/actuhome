import { after, NextResponse } from "next/server";
import {
  AuthCodeRateLimitError,
  consumeAuthSecret,
  deleteAuthSecret,
  issueAuthCode,
} from "@/lib/auth-codes";
import {
  deliverAuthCode,
  isAuthDeliveryConfigured,
} from "@/lib/auth-delivery";
import { createSessionForUser, isSameOriginRequest, sanitizeUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { sendWelcomeEmailOnce } from "@/lib/welcome-email";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const target = String(body.target ?? "").trim();
    const subject = target.includes("@")
      ? target.toLowerCase()
      : target.replace(/\D/g, "");
    const channel = target.includes("@") ? "email" : "whatsapp";
    const code = String(body.code ?? "");
    if (!subject || !/^\d{6}$/.test(code)) {
      return NextResponse.json(
        { error: "Saisissez le code à 6 chiffres reçu." },
        { status: 400 }
      );
    }

    const valid = await consumeAuthSecret(subject, "register", code);
    if (!valid) {
      return NextResponse.json(
        { error: "Code invalide ou expiré. Demandez un nouveau code." },
        { status: 400 }
      );
    }

    const user = await pgRepo.findUserByIdentifier(subject);
    if (!user) {
      return NextResponse.json(
        { error: "Impossible de vérifier ce compte. Recommencez l'inscription." },
        { status: 404 }
      );
    }
    await pgRepo.markUserVerified(user.id, channel);
    await createSessionForUser(user.id, "email", body.remember === true);
    const verifiedUser = (await pgRepo.findUserById(user.id)) ?? user;
    const agency = await pgRepo.findAgencyByOwnerId(user.id);
    // Inscription terminée : mail de bienvenue envoyé après la réponse
    // (un compte encore en onboarding le recevra à la fin de l'onboarding).
    if (verifiedUser.onboardingCompleted !== false) after(() => sendWelcomeEmailOnce(verifiedUser));
    return NextResponse.json({
      user: sanitizeUser(verifiedUser),
      agency,
    });
  } catch (error) {
    console.error("Échec de la vérification du compte ActuHome.", error);
    return NextResponse.json(
      { error: "La vérification a échoué. Veuillez réessayer." },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const target = String(body.target ?? "").trim();
    const channel = target.includes("@") ? "email" : "whatsapp";
    const subject =
      channel === "email" ? target.toLowerCase() : target.replace(/\D/g, "");
    const user = await pgRepo.findUserByIdentifier(subject);
    if (!user) {
      return NextResponse.json({ error: "Impossible de renvoyer le code." }, { status: 400 });
    }

    if (
      process.env.NODE_ENV === "production" &&
      !isAuthDeliveryConfigured(channel)
    ) {
      return NextResponse.json(
        { error: "Le service d'envoi du code n'est pas configuré." },
        { status: 503 }
      );
    }
    const { code } = await issueAuthCode(subject, "register");
    try {
      const delivery = await deliverAuthCode(channel, subject, code);
      return NextResponse.json({
        ok: true,
        developmentCode: delivery.developmentCode,
      });
    } catch (error) {
      await deleteAuthSecret(subject, "register");
      throw error;
    }
  } catch (error) {
    if (error instanceof AuthCodeRateLimitError) {
      return NextResponse.json(
        { error: error.message, retryAfterSeconds: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    console.error("Échec du renvoi du code ActuHome.", error);
    return NextResponse.json(
      { error: "Impossible de renvoyer le code pour le moment." },
      { status: 500 }
    );
  }
}
