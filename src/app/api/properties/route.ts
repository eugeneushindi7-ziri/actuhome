import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { generatePropertyRefCode } from "@/lib/ref-code";
import { Property } from "@/types/actuhome";
import { validateNewProperty } from "@/lib/property-validation";
import { getSiteSettings } from "@/lib/admin-repo";
import { withPublicRefresh } from "@/lib/seo/refresh-public-pages";
import { broadcastNewPropertyPush } from "@/lib/push-notifications";

export async function GET() {
  const [allProperties, agencies, user] = await Promise.all([
    pgRepo.listProperties(),
    pgRepo.listAgencies(),
    getSessionUser(),
  ]);
  const ownedAgency = user ? await pgRepo.findAgencyByOwnerId(user.id) : null;
  const availableAgencyIds = new Set(
    agencies.filter((agency) => !agency.isSuspended).map((agency) => agency.id)
  );
  const properties = allProperties.filter(
    (property) =>
      user?.role === "admin" ||
      (property.status === "active" &&
        availableAgencyIds.has(property.agencyId)) ||
      property.agencyId === ownedAgency?.id
  );
  return NextResponse.json({ properties });
}

async function handlePOST(req: Request) {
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
      return NextResponse.json({ error: "Connectez-vous pour publier un bien." }, { status: 401 });
    }
    if (user.role !== "admin" && !(await getSiteSettings()).features.publishingOpen) {
      return NextResponse.json(
        { error: "La publication de nouvelles annonces est momentanément fermée." },
        { status: 403 }
      );
    }
    if (user.role !== "seller" && user.role !== "agency") {
      return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
    }
    const validation = validateNewProperty(body, { requireDescription: true });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;
    const agency = await pgRepo.findAgencyByOwnerId(user.id);
    if (!agency || agency.id !== input.agencyId) {
      return NextResponse.json({ error: "Vous ne pouvez publier que pour votre propre profil vendeur." }, { status: 403 });
    }
    if (agency.isSuspended) {
      return NextResponse.json(
        { error: "Votre profil vendeur est suspendu. Contactez l’assistance." },
        { status: 403 }
      );
    }

    const newProperty: Property = {
      id: crypto.randomUUID(),
      refCode: generatePropertyRefCode(),
      ...input,
      status: "active",
      isSponsored: false,
      viewsCount: 0,
      whatsappClicksCount: 0,
      favoritesCount: 0,
      createdAt: new Date().toISOString(),
    };

    const stored = await pgRepo.insertProperty(newProperty);
    void broadcastNewPropertyPush(stored).catch((err) => {
      console.error("Échec de l’envoi des notifications push :", err);
    });
    return NextResponse.json({ property: stored }, { status: 201 });
  } catch (error) {
    console.error("Échec de création d’une annonce ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de la création du bien." },
      { status: 500 }
    );
  }
}

// Pages publiques (annonces, profils, accueil, plan du site) régénérées après chaque modification réussie.
export const POST = withPublicRefresh(handlePOST);
