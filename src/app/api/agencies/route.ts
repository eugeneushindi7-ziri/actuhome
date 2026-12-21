import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { Agency } from "@/types/actuhome";
import { validateNewAgency } from "@/lib/agency-validation";
import { validateAgencyModeration } from "@/lib/admin-moderation-validation";
import { withPublicRefresh } from "@/lib/seo/refresh-public-pages";

export async function GET() {
  const [allAgencies, user] = await Promise.all([
    pgRepo.listAgencies(),
    getSessionUser(),
  ]);
  const ownedAgency = user ? await pgRepo.findAgencyByOwnerId(user.id) : null;
  const agencies = allAgencies.filter(
    (agency) =>
      user?.role === "admin" ||
      !agency.isSuspended ||
      agency.id === ownedAgency?.id
  );
  return NextResponse.json({
    agencies: agencies.map((agency) =>
      user?.role === "admin" || agency.ownerId === user?.id
        ? agency
        : { ...agency, ownerId: "" }
    ),
  });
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
      return NextResponse.json({ error: "Connectez-vous pour créer votre profil vendeur." }, { status: 401 });
    }
    if (user.role !== "seller" && user.role !== "agency") {
      return NextResponse.json({ error: "Un compte vendeur est requis." }, { status: 403 });
    }

    const validation = validateNewAgency(body);
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const input = validation.value;

    const now = Date.now();
    const cleanSlug =
      input.name
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") +
      `-${now.toString().slice(-4)}`;

    const existingAgency = await pgRepo.findAgencyByOwnerId(user.id);
    if (existingAgency) {
      const updatedAgency = await pgRepo.updateAgency(existingAgency.id, {
        name: input.name,
        accountType: input.accountType,
        city: input.city,
        neighborhood: input.neighborhood,
        whatsappNumber: input.whatsappNumber,
        bio: input.bio,
      });
      if (!updatedAgency) {
        return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 404 });
      }
      return NextResponse.json({ agency: updatedAgency });
    }

    const newAgency: Agency = {
      id: crypto.randomUUID(),
      ownerId: user.id,
      name: input.name,
      slug: cleanSlug,
      accountType: input.accountType,
      logoUrl: user.avatarUrl,
      coverUrl:
        "",
      bio: input.bio,
      city: input.city,
      neighborhood: input.neighborhood,
      whatsappNumber: input.whatsappNumber,
      isVerified: false,
      verificationStatus: "none",
      reactivityScore: 0,
      responseTimeLabel: "< 15 min",
      isSuspended: false,
      createdAt: new Date(now).toISOString(),
    };

    await pgRepo.insertAgency(newAgency);

    return NextResponse.json({ agency: newAgency }, { status: 201 });
  } catch (error) {
    console.error("Échec d’enregistrement d’un profil vendeur ActuHome.", error);
    return NextResponse.json(
      { error: "Erreur lors de l'inscription." },
      { status: 500 }
    );
  }
}

async function handlePATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour modérer les profils." }, { status: 401 });
  }
  if (user.role !== "admin") {
    return NextResponse.json({ error: "Accès réservé à l'administration." }, { status: 403 });
  }
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }
  const validation = validateAgencyModeration(body);
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  const { id, isVerified, isSuspended } = validation.value;

  if (isVerified && !(await pgRepo.canActivatePaidBadge(id))) {
    return NextResponse.json(
      { error: "Un Badge Bleu actif exige une demande approuvée et un abonnement payé valide." },
      { status: 409 }
    );
  }
  const updated = await pgRepo.updateAgency(id, {
    ...(typeof isVerified === "boolean"
      ? {
          isVerified,
          verificationStatus: isVerified ? "approved" : "rejected",
        }
      : {}),
    ...(typeof isSuspended === "boolean" ? { isSuspended } : {}),
  });

  if (!updated) {
    return NextResponse.json({ error: "Agence introuvable" }, { status: 404 });
  }
  return NextResponse.json({ agency: updated });
}

// Pages publiques (annonces, profils, accueil, plan du site) régénérées après chaque modification réussie.
export const POST = withPublicRefresh(handlePOST);
export const PATCH = withPublicRefresh(handlePATCH);
