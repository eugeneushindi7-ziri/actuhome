import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { validateNewAgency } from "@/lib/agency-validation";
import { isWhatsAppOtpRequired } from "@/lib/auth-delivery";
import { pgRepo } from "@/lib/postgres-db";
import { withPublicRefresh } from "@/lib/seo/refresh-public-pages";

async function handlePATCH(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Connectez-vous pour modifier votre profil professionnel." },
      { status: 401 }
    );
  }
  if (user.role !== "seller" && user.role !== "agency") {
    return NextResponse.json(
      { error: "Un compte vendeur ou agence est requis." },
      { status: 403 }
    );
  }

  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (!agency) {
    return NextResponse.json(
      { error: "Aucun profil professionnel n’est associé à ce compte." },
      { status: 404 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
  }

  const validation = validateNewAgency({
    ...(typeof body === "object" && body !== null && !Array.isArray(body)
      ? body
      : {}),
    accountType: agency.accountType,
  });
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  if (
    validation.value.whatsappNumber !== agency.whatsappNumber &&
    isWhatsAppOtpRequired() &&
    (!user.whatsappVerified ||
      validation.value.whatsappNumber !== user.phoneWhatsapp)
  ) {
    return NextResponse.json(
      {
        error:
          "Vérifiez le nouveau numéro WhatsApp sur votre compte avant de l’associer au profil professionnel.",
      },
      { status: 400 }
    );
  }

  try {
    const updated = await pgRepo.updateAgency(agency.id, {
      name: validation.value.name,
      city: validation.value.city,
      neighborhood: validation.value.neighborhood,
      whatsappNumber: validation.value.whatsappNumber,
      bio: validation.value.bio,
    });
    if (!updated) {
      return NextResponse.json(
        { error: "Profil professionnel introuvable." },
        { status: 404 }
      );
    }
    return NextResponse.json({ agency: updated });
  } catch (error) {
    console.error("Échec de la mise à jour du profil professionnel.", error);
    return NextResponse.json(
      { error: "Impossible de mettre à jour le profil professionnel." },
      { status: 500 }
    );
  }
}

// Pages publiques (annonces, profils, accueil, plan du site) régénérées après chaque modification réussie.
export const PATCH = withPublicRefresh(handlePATCH);
