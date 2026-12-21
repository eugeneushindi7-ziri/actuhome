import { NextResponse } from "next/server";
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
import { getSessionUserId, isSameOriginRequest, sanitizeUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Connectez-vous pour vérifier ce numéro." }, { status: 401 });
    }

    const user = await pgRepo.findUserById(userId);
    if (!user) {
      return NextResponse.json({ error: "Utilisateur introuvable." }, { status: 404 });
    }

    const body = await req.json();
    const action = String(body.action || "");
    const phone = String(body.phone || "").replace(/\D/g, "");
    if (phone.length < 8 || phone.length > 15) {
      return NextResponse.json(
        { error: "Veuillez saisir un numéro WhatsApp valide." },
        { status: 400 }
      );
    }
    const subject = `${userId}:${phone}`;

    if (action === "request") {
      if (
        process.env.NODE_ENV === "production" &&
        !isAuthDeliveryConfigured("whatsapp")
      ) {
        return NextResponse.json(
          { error: "La vérification WhatsApp n'est pas configurée." },
          { status: 503 }
        );
      }
      const { code } = await issueAuthCode(subject, "seller_phone");
      try {
        const delivery = await deliverAuthCode("whatsapp", phone, code);
        return NextResponse.json({
          message: "Code envoyé.",
          destination: phone,
          developmentCode: delivery.developmentCode,
        });
      } catch (error) {
        await deleteAuthSecret(subject, "seller_phone");
        throw error;
      }
    }

    if (action === "verify") {
      const code = String(body.code || "").replace(/\D/g, "");
      if (code.length !== 6) {
        return NextResponse.json(
          { error: "Saisissez le code à 6 chiffres." },
          { status: 400 }
        );
      }
      const valid = await consumeAuthSecret(subject, "seller_phone", code);
      if (!valid) {
        return NextResponse.json(
          { error: "Code invalide ou expiré. Demandez-en un nouveau." },
          { status: 400 }
        );
      }
      const updatedUser = await pgRepo.updateUserProfile(userId, {
        phoneWhatsapp: phone,
        whatsappVerified: true,
      });
      return NextResponse.json({
        user: updatedUser ? sanitizeUser(updatedUser) : null,
        message: "Numéro WhatsApp vérifié.",
      });
    }

    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthCodeRateLimitError) {
      return NextResponse.json(
        { error: error.message, retryAfterSeconds: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    console.error("Seller phone verification failed:", error);
    return NextResponse.json(
      { error: "Impossible de vérifier ce numéro pour le moment." },
      { status: 500 }
    );
  }
}
