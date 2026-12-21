import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  getSessionUserId,
  isSameOriginRequest,
  sanitizeUser,
} from "@/lib/auth";
import { isWhatsAppOtpRequired } from "@/lib/auth-delivery";
import { pgRepo } from "@/lib/postgres-db";
import { DEFAULT_CITY } from "@/lib/rdc";
import { Agency } from "@/types/actuhome";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json(
        {
          error:
            "Vous devez être connecté pour activer votre profil vendeur.",
        },
        { status: 401 }
      );
    }

    const body = await req.json();
    const {
      accountType = "individual",
      agencyName,
      city = DEFAULT_CITY,
      neighborhood = "Gombe",
      whatsappNumber,
      bio,
    } = body;

    const cleanPhone = String(whatsappNumber || "").replace(/[^\d]/g, "");
    if (cleanPhone.length < 8) {
      return NextResponse.json(
        { error: "Veuillez saisir un numéro WhatsApp valide." },
        { status: 400 }
      );
    }

    const user = await pgRepo.findUserById(userId);
    if (!user) {
      return NextResponse.json(
        { error: "Utilisateur introuvable." },
        { status: 404 }
      );
    }
    if (user.role === "admin") {
      return NextResponse.json(
        { error: "Un compte administrateur ne peut pas devenir vendeur." },
        { status: 403 }
      );
    }
    const phoneVerified = user.phoneWhatsapp === cleanPhone && user.whatsappVerified;
    if (isWhatsAppOtpRequired() && !phoneVerified) {
      return NextResponse.json(
        { error: "Vérifiez votre numéro WhatsApp avant d'activer le profil vendeur." },
        { status: 400 }
      );
    }

    const updatedUser = await pgRepo.updateUserProfile(userId, {
      phoneWhatsapp: cleanPhone,
      whatsappVerified: phoneVerified,
      role: accountType === "agency" ? "agency" : "seller",
      city: String(city || user.city).trim(),
    });

    const existingAgency = await pgRepo.findAgencyByOwnerId(userId);
    const displayName = String(agencyName || user.fullName).trim();

    let agency: Agency | null = null;
    if (existingAgency) {
      agency = await pgRepo.updateAgency(existingAgency.id, {
        name: displayName,
        accountType: accountType === "agency" ? "agency" : "individual",
        city: String(city || user.city).trim(),
        neighborhood: String(neighborhood || "Centre").trim(),
        whatsappNumber: cleanPhone,
        bio: bio ? String(bio).trim() : undefined,
      });
    } else {
      const slugBase = displayName
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");

      agency = {
        id: crypto.randomUUID(),
        ownerId: userId,
        name: displayName,
        slug: `${slugBase || "vendeur"}-${crypto.randomBytes(2).toString("hex")}`,
        accountType: accountType === "agency" ? "agency" : "individual",
        logoUrl: user.avatarUrl,
        coverUrl:
          "",
        bio:
          String(bio || "").trim() ||
          "Vendeur ActuHome joignable directement sur WhatsApp.",
        city: String(city || user.city).trim(),
        neighborhood: String(neighborhood || "Centre").trim(),
        whatsappNumber: cleanPhone,
        isVerified: false,
        verificationStatus: "none",
        reactivityScore: 0,
        responseTimeLabel: "< 15 min",
        isSuspended: false,
        createdAt: new Date().toISOString(),
      };
      await pgRepo.insertAgency(agency);
    }

    return NextResponse.json({
      user: sanitizeUser(updatedUser ?? user),
      agency,
    });
  } catch {
    return NextResponse.json(
      { error: "Impossible de finaliser le profil vendeur." },
      { status: 500 }
    );
  }
}
