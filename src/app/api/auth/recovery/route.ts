import { NextResponse } from "next/server";
import {
  AuthCodeRateLimitError,
  consumeAuthSecret,
  deleteAuthSecret,
  issueAuthCode,
  issuePasswordResetToken,
} from "@/lib/auth-codes";
import {
  AuthDeliveryChannel,
  deliverAuthCode,
  deliverPasswordResetLink,
  isAuthDeliveryConfigured,
} from "@/lib/auth-delivery";
import { hashPassword, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

const GENERIC_SUCCESS =
  "Si un compte correspond à ces informations, les instructions de récupération viennent d'être envoyées.";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const action = String(body.action ?? "");
    const identifier = String(body.identifier ?? body.target ?? "").trim();
    const isEmail = identifier.includes("@");
    const channel: AuthDeliveryChannel = isEmail ? "email" : "whatsapp";
    const subject = isEmail
      ? identifier.toLowerCase()
      : identifier.replace(/\D/g, "");

    if (!subject && action !== "reset") {
      return NextResponse.json(
        { error: "Saisissez une adresse e-mail ou un numéro WhatsApp valide." },
        { status: 400 }
      );
    }

    if (action === "request") {
      if (
        process.env.NODE_ENV === "production" &&
        !isAuthDeliveryConfigured(channel)
      ) {
        return NextResponse.json(
          { error: "Le service de récupération n'est pas configuré." },
          { status: 503 }
        );
      }

      const user = await pgRepo.findUserByIdentifier(subject);
      if (!user) {
        return NextResponse.json({ message: GENERIC_SUCCESS });
      }

      const destination =
        channel === "email" ? user.email : user.phoneWhatsapp.replace(/\D/g, "");
      if (!destination) {
        return NextResponse.json({ message: GENERIC_SUCCESS });
      }
      if (channel === "email") {
        const token = await issuePasswordResetToken(user.id);
        const resetUrl = new URL(
          "/reinitialiser",
          process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin
        );
        resetUrl.hash = new URLSearchParams({
          user: user.id,
          token,
        }).toString();
        try {
          const delivery = await deliverPasswordResetLink(
            destination,
            resetUrl.toString()
          );
          return NextResponse.json({
            message: GENERIC_SUCCESS,
            developmentLink: delivery.developmentLink,
          });
        } catch (error) {
          await deleteAuthSecret(user.id, "password_reset_token");
          throw error;
        }
      }

      const { code } = await issueAuthCode(destination, "password_reset");
      try {
        const delivery = await deliverAuthCode(channel, destination, code);
        return NextResponse.json({
          message: GENERIC_SUCCESS,
          developmentCode: delivery.developmentCode,
        });
      } catch (error) {
        await deleteAuthSecret(destination, "password_reset");
        throw error;
      }
    }

    if (action === "verify") {
      const user = await pgRepo.findUserByIdentifier(subject);
      const code = String(body.code ?? "");
      const isValid =
        Boolean(user) &&
        /^\d{6}$/.test(code) &&
        (await consumeAuthSecret(subject, "password_reset", code));
      if (!isValid) {
        return NextResponse.json(
          { error: "Code invalide ou expiré. Demandez un nouveau code." },
          { status: 400 }
        );
      }
      const resetToken = await issuePasswordResetToken(subject);
      return NextResponse.json({ resetToken });
    }

    if (action === "reset") {
      const password = String(body.password ?? "");
      const resetToken = String(body.resetToken ?? "");
      if (password.length < 10) {
        return NextResponse.json(
          { error: "Choisissez un mot de passe d'au moins 10 caractères." },
          { status: 400 }
        );
      }
      const user = body.userId
        ? await pgRepo.findUserById(String(body.userId))
        : await pgRepo.findUserByIdentifier(subject);
      if (!user) {
        return NextResponse.json(
          { error: "Cette demande a expiré. Recommencez la récupération." },
          { status: 400 }
        );
      }
      const resetSubject = body.userId ? user.id : subject;
      const valid = await consumeAuthSecret(
        resetSubject,
        "password_reset_token",
        resetToken
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Cette demande a expiré. Recommencez la récupération." },
          { status: 400 }
        );
      }
      await pgRepo.setUserPassword(user.id, hashPassword(password));
      if (body.userId) {
        await pgRepo.markUserVerified(user.id, "email");
      }
      await pgRepo.revokeUserSessions(user.id);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (error) {
    if (error instanceof AuthCodeRateLimitError) {
      return NextResponse.json({ message: GENERIC_SUCCESS });
    }
    console.error("Échec du flux de récupération ActuHome.", error);
    return NextResponse.json(
      { error: "La récupération a échoué. Veuillez réessayer." },
      { status: 500 }
    );
  }
}
