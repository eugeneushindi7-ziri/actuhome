import crypto from "crypto";
import { NextResponse } from "next/server";
import { AuthCodeRateLimitError, deleteAuthSecret, issueAuthCode } from "@/lib/auth-codes";
import {
  AuthDeliveryChannel,
  AuthDeliveryError,
  deliverAuthCode,
  isAuthDeliveryConfigured,
} from "@/lib/auth-delivery";
import { hashPassword, isSameOriginRequest } from "@/lib/auth";
import { validateRegistrationInput } from "@/lib/auth-input-validation";
import { pgRepo } from "@/lib/postgres-db";
import { DEFAULT_CITY } from "@/lib/rdc";
import { Agency, UserProfile } from "@/types/actuhome";
import { getSiteSettings } from "@/lib/admin-repo";

function maskDestination(destination: string, channel: AuthDeliveryChannel): string {
  if (channel === "email") {
    const [name, domain] = destination.split("@");
    return `${name.slice(0, 1)}***@${domain}`;
  }
  return `+${destination.slice(0, 3)}******${destination.slice(-2)}`;
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  if (!(await getSiteSettings()).features.registrationsOpen) {
    return NextResponse.json(
      { error: "Les inscriptions sont momentanément fermées. Réessayez plus tard." },
      { status: 403 }
    );
  }

  let codeSubject = "";
  let codeIssued = false;
  let insertedUserId: string | null = null;
  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    const validation = validateRegistrationInput(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;
    const cleanEmail = input.email;
    const cleanName = input.fullName;
    const cleanPassword = input.password;
    const role = input.role;
    const cleanCity = input.city;
    const cleanPhone = input.phoneWhatsapp;
    const isSellerRole = role !== "client";
    const agencyName = input.agencyName ?? "";
    if (isSellerRole && !agencyName) {
      return NextResponse.json(
        { error: "Renseignez le nom professionnel." },
        { status: 400 }
      );
    }

    const existingUser = await pgRepo.findUserByEmail(cleanEmail);
    if (existingUser) {
      const neverVerified =
        existingUser.authProvider === "email" &&
        !existingUser.emailVerified &&
        !existingUser.whatsappVerified;
      if (neverVerified) {
        // Inscription précédente jamais confirmée (code non reçu, onglet fermé…) :
        // le compte n'a jamais été accessible, on le remplace par cette nouvelle demande.
        await pgRepo.deleteUserById(existingUser.id);
      } else if (existingUser.authProvider === "google" && !existingUser.passwordHash) {
        return NextResponse.json(
          {
            error:
              "Cette adresse est déjà liée à un compte Google. Utilisez « Continuer avec Google » pour vous connecter.",
          },
          { status: 409 }
        );
      } else {
        return NextResponse.json(
          {
            error:
              "Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ».",
          },
          { status: 409 }
        );
      }
    }

    // Les vendeurs reçoivent le code sur WhatsApp quand Twilio est configuré;
    // sinon tout le monde est vérifié par e-mail (Resend suffit en production).
    const channel: AuthDeliveryChannel =
      isSellerRole && isAuthDeliveryConfigured("whatsapp") ? "whatsapp" : "email";
    if (
      process.env.NODE_ENV === "production" &&
      !isAuthDeliveryConfigured(channel)
    ) {
      return NextResponse.json(
        {
          error:
            channel === "email"
              ? "La validation par e-mail n'est pas configurée. Veuillez contacter l'assistance."
              : "La validation WhatsApp n'est pas configurée. Veuillez contacter l'assistance.",
        },
        { status: 503 }
      );
    }

    codeSubject = channel === "email" ? cleanEmail : cleanPhone;
    const { code } = await issueAuthCode(codeSubject, "register");
    codeIssued = true;
    const delivery = await deliverAuthCode(channel, codeSubject, code);

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const user: UserProfile = {
      id: userId,
      email: cleanEmail,
      fullName: cleanName,
      avatarUrl: `https://ui-avatars.com/api/?name=${encodeURIComponent(
        cleanName
      )}&background=1E3A5F&color=fff&bold=true`,
      phoneWhatsapp: cleanPhone,
      whatsappVerified: false,
      role,
      city: cleanCity || DEFAULT_CITY,
      authProvider: "email",
      emailVerified: false,
      passwordHash: hashPassword(cleanPassword),
      createdAt: now,
    };

    await pgRepo.insertUser(user);
    insertedUserId = userId;

    let agency: Agency | null = null;
    if (isSellerRole) {
      const name = agencyName;
      const slugBase = name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      agency = {
        id: crypto.randomUUID(),
        ownerId: userId,
        name,
        slug: `${slugBase || "vendeur"}-${crypto.randomBytes(3).toString("hex")}`,
        accountType: role === "agency" ? "agency" : "individual",
        logoUrl: user.avatarUrl,
        coverUrl:
          "",
        bio: "Compte créé sur ActuHome avec contact WhatsApp direct.",
        city: cleanCity,
        neighborhood: input.neighborhood || "Centre",
        whatsappNumber: cleanPhone,
        isVerified: false,
        verificationStatus: "none",
        reactivityScore: 0,
        responseTimeLabel: "< 15 min",
        isSuspended: false,
        createdAt: now,
      };
      await pgRepo.insertAgency(agency);
    }

    return NextResponse.json(
      {
        verificationRequired: true,
        channel,
        destination: maskDestination(codeSubject, channel),
        developmentCode: delivery.developmentCode,
      },
      { status: 201 }
    );
  } catch (error) {
    if (codeIssued && codeSubject) {
      try {
        await deleteAuthSecret(codeSubject, "register");
      } catch (cleanupError) {
        console.error("Impossible de supprimer un code d'inscription invalide.", cleanupError);
      }
    }
    console.error("Échec de la création du compte ActuHome.", error);
    if (insertedUserId) {
      try {
        await pgRepo.deleteUserById(insertedUserId);
      } catch (cleanupError) {
        console.error("Impossible d'annuler la création partielle du compte.", cleanupError);
      }
    }
    if (error instanceof AuthDeliveryError) {
      return NextResponse.json({ error: error.message }, { status: 502 });
    }
    if (error instanceof AuthCodeRateLimitError) {
      return NextResponse.json(
        { error: error.message, retryAfterSeconds: error.retryAfterSeconds },
        { status: 429 }
      );
    }
    return NextResponse.json(
      {
        error: "Impossible de créer le compte. Veuillez réessayer.",
      },
      { status: 500 }
    );
  }
}
