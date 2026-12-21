import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { isDemoDataEnabled } from "@/lib/runtime-policy";
import { AdCampaign } from "@/types/actuhome";
import {
  validateCampaignStatusUpdate,
  validateNewCampaign,
} from "@/lib/campaign-validation";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour consulter vos campagnes." }, { status: 401 });
  }
  const allCampaigns = await pgRepo.listCampaigns();
  const agency = user.role === "admin" ? null : await pgRepo.findAgencyByOwnerId(user.id);
  const adCampaigns =
    user.role === "admin"
      ? allCampaigns
      : allCampaigns.filter(
          (campaign) => campaign.agencyId === agency?.id
        );
  return NextResponse.json({ adCampaigns });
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

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Connectez-vous pour créer une campagne." }, { status: 401 });
    }
    if (user.role !== "seller" && user.role !== "agency") {
      return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
    }
    const validation = validateNewCampaign(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;
    const agency = await pgRepo.findAgencyByOwnerId(user.id);
    if (!agency || agency.id !== input.agencyId) {
      return NextResponse.json({ error: "Vous ne pouvez créer une campagne que pour votre propre profil vendeur." }, { status: 403 });
    }
    if (agency.isSuspended) {
      return NextResponse.json(
        { error: "Votre profil vendeur est suspendu. Contactez l’assistance." },
        { status: 403 }
      );
    }
    if (!isDemoDataEnabled()) {
      return NextResponse.json(
        {
          error:
            "Les campagnes payantes ne sont disponibles qu'en démo locale. Aucun prestataire de paiement sécurisé n'est configuré et aucune campagne n'a été créée ni facturée.",
        },
        { status: 503 }
      );
    }
    if (input.targetType === "property" && input.propertyId) {
      const property = await pgRepo.findPropertyById(input.propertyId);
      if (!property || property.agencyId !== agency.id) {
        return NextResponse.json({ error: "Le bien associé ne vous appartient pas." }, { status: 403 });
      }
    }
    if (input.targetType === "story" && input.storyId) {
      const story = await pgRepo.findStoryById(input.storyId);
      if (!story || story.agencyId !== agency.id) {
        return NextResponse.json({ error: "La story associée ne vous appartient pas." }, { status: 403 });
      }
    }

    const now = Date.now();
    const days = input.durationDays;
    const newCampaign: AdCampaign = {
      id: crypto.randomUUID(),
      agencyId: input.agencyId,
      targetType: input.targetType,
      propertyId: input.propertyId,
      storyId: input.storyId,
      objective: input.objective,
      targetCity: input.targetCity,
      targetPropertyType: input.targetPropertyType,
      budgetTier: input.budgetTier,
      durationDays: days,
      budgetAmount: input.budgetAmount,
      paymentMethod: input.paymentMethod,
      paymentOperator:
        input.paymentOperator ||
        (input.paymentMethod === "card" ? "Visa / Mastercard" : "M-Pesa"),
      paymentStatus: "pending",
      status: "paused",
      impressions: 0,
      detailClicks: 0,
      whatsappClicks: 0,
      startsAt: new Date(now).toISOString(),
      endsAt: new Date(now + days * 86400 * 1000).toISOString(),
      createdAt: new Date(now).toISOString(),
    };

    await pgRepo.insertCampaign(newCampaign);
    return NextResponse.json({ campaign: newCampaign }, { status: 201 });
  } catch (error) {
    console.error("Échec de création d’une campagne ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de la création de la campagne." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour modifier une campagne." }, { status: 401 });
  }
  if (user.role !== "seller" && user.role !== "agency") {
    return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
  }
  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (!agency) {
    return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  const validation = validateCampaignStatusUpdate(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const { id, status } = validation;
  const campaign = await pgRepo.findCampaignById(id);
  if (!campaign || campaign.agencyId !== agency.id) {
    return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 });
  }
  if (status === "active" && campaign.paymentStatus !== "paid") {
    return NextResponse.json(
      { error: "Un paiement confirmé est requis avant l’activation." },
      { status: 409 }
    );
  }
  if (agency.isSuspended && status === "active") {
    return NextResponse.json(
      { error: "Un profil vendeur suspendu ne peut pas réactiver une campagne." },
      { status: 403 }
    );
  }
  const updated = await pgRepo.updateCampaignStatus(id, agency.id, status);
  if (!updated) {
    return NextResponse.json({ error: "Campagne introuvable" }, { status: 404 });
  }
  return NextResponse.json({ campaign: updated });
}
