import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { AgencyReview } from "@/types/actuhome";

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Données d'avis invalides." }, { status: 400 });
    }
    const agencyId =
      typeof body.agencyId === "string" ? body.agencyId.trim() : "";
    const rating = Number(body.rating);
    const comment =
      typeof body.comment === "string" ? body.comment.trim() : "";

    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Connectez-vous pour publier un avis." }, { status: 401 });
    }
    if (user.role !== "client") {
      return NextResponse.json({ error: "Seuls les comptes clients peuvent publier un avis." }, { status: 403 });
    }

    if (
      !agencyId ||
      !Number.isInteger(rating) ||
      rating < 1 ||
      rating > 5 ||
      !comment ||
      comment.length > 1500
    ) {
      return NextResponse.json(
        { error: "Saisissez une note entière de 1 à 5 et un commentaire de 1 500 caractères maximum." },
        { status: 400 }
      );
    }

    const agency = await pgRepo.findAgencyById(agencyId);
    if (!agency || agency.isSuspended) {
      return NextResponse.json({ error: "Profil vendeur introuvable." }, { status: 404 });
    }
    if (agency.ownerId === user.id) {
      return NextResponse.json({ error: "Vous ne pouvez pas noter votre propre profil." }, { status: 403 });
    }

    const review: AgencyReview = {
      id: crypto.randomUUID(),
      agencyId,
      reviewerUserId: user.id,
      authorName: user.fullName,
      rating,
      comment,
      verifiedWhatsappContact: false,
      createdAt: new Date().toISOString(),
    };

    const inserted = await pgRepo.insertReview(review);
    if (!inserted) {
      return NextResponse.json(
        { error: "Vous avez déjà publié un avis pour ce profil." },
        { status: 409 }
      );
    }
    const { reviewerUserId: _reviewerUserId, ...publicReview } = review;
    void _reviewerUserId;
    return NextResponse.json({ review: publicReview }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Erreur lors de l'envoi de l'avis." },
      { status: 500 }
    );
  }
}
