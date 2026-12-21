import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { validateReviewPatch } from "@/lib/review-validation";

type Params = { params: Promise<{ id: string }> };

/** L'auteur d'un avis peut le corriger ; il reste lié à son compte. */
export async function PATCH(req: Request, { params }: Params) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour modifier votre avis." }, { status: 401 });
  }
  const { id } = await params;
  const review = await pgRepo.findReviewById(id);
  if (!review) {
    return NextResponse.json({ error: "Avis introuvable." }, { status: 404 });
  }
  if (review.reviewerUserId !== user.id) {
    return NextResponse.json({ error: "Vous ne pouvez modifier que vos propres avis." }, { status: 403 });
  }
  const validation = validateReviewPatch(await req.json().catch(() => null));
  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }
  await pgRepo.updateReview(id, validation.value);
  return NextResponse.json({ ok: true });
}

/** L'auteur (ou l'administration) peut retirer un avis. */
export async function DELETE(req: Request, { params }: Params) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour supprimer votre avis." }, { status: 401 });
  }
  const { id } = await params;
  const review = await pgRepo.findReviewById(id);
  if (!review) {
    return NextResponse.json({ error: "Avis introuvable." }, { status: 404 });
  }
  if (user.role !== "admin" && review.reviewerUserId !== user.id) {
    return NextResponse.json({ error: "Vous ne pouvez supprimer que vos propres avis." }, { status: 403 });
  }
  await pgRepo.deleteReview(id);
  return NextResponse.json({ ok: true });
}
