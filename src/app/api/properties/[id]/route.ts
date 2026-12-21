import { NextResponse } from "next/server";
import { getSessionUser, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { validateNewProperty } from "@/lib/property-validation";
import { withPublicRefresh } from "@/lib/seo/refresh-public-pages";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const property = await pgRepo.findPropertyById(id);
  if (!property) {
    return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
  }
  const user = await getSessionUser();
  const [agency, allAgencies] = await Promise.all([
    user && user.role !== "admin"
      ? pgRepo.findAgencyByOwnerId(user.id)
      : Promise.resolve(null),
    pgRepo.listAgencies(),
  ]);
  const propertyAgency = allAgencies.find((item) => item.id === property.agencyId);
  if (
    user?.role !== "admin" &&
    ((property.status !== "active" || propertyAgency?.isSuspended) &&
      agency?.id !== property.agencyId)
  ) {
    return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
  }
  return NextResponse.json({ property });
}

async function handlePATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const { id } = await context.params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour modifier ce bien." }, { status: 401 });
  }
  const property = await pgRepo.findPropertyById(id);
  if (!property) {
    return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
  }
  const agency = user.role === "admin" ? null : await pgRepo.findAgencyByOwnerId(user.id);
  if (user.role !== "admin" && agency?.id !== property.agencyId) {
    return NextResponse.json({ error: "Vous ne pouvez modifier que vos propres biens." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  if (body && typeof body === "object" && body.details !== undefined) {
    if (user.role !== "admin" && property.status === "suspended") {
      return NextResponse.json(
        { error: "Ce bien est suspendu par l'administration et ne peut pas être modifié." },
        { status: 403 }
      );
    }
    // Description libre : on conserve le texte saisi ou la valeur par défaut si vide.
    const normalize = (text: unknown) => {
      const t = typeof text === "string" ? text.trim() : "";
      return t === "Bien publié sur ActuHome." ? "" : t;
    };
    const validation = validateNewProperty(
      { ...body.details, agencyId: property.agencyId },
      { requireDescription: normalize(body.details?.description) !== normalize(property.description) }
    );
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }
    const { agencyId: _agencyId, ...details } = validation.value;
    void _agencyId;
    const ownerId =
      agency?.ownerId ??
      (await pgRepo.listAgencies()).find((item) => item.id === property.agencyId)?.ownerId ??
      user.id;
    const updated = await pgRepo.updatePropertyDetails(id, details, ownerId);
    if (!updated) {
      return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
    }
    return NextResponse.json({ property: updated });
  }
  if (
    body.status !== undefined &&
    !["active", "sold", "rented", "suspended"].includes(body.status)
  ) {
    return NextResponse.json({ error: "Statut de bien invalide." }, { status: 400 });
  }
  if (
    user.role !== "admin" &&
    (body.status === "suspended" || property.status === "suspended")
  ) {
    return NextResponse.json(
      { error: "Seule l'administration peut suspendre ou réactiver un bien." },
      { status: 403 }
    );
  }
  if (body.isSponsored !== undefined && user.role !== "admin") {
    return NextResponse.json({ error: "Seule l'administration peut gérer les annonces sponsorisées." }, { status: 403 });
  }
  const updatedProperty = await pgRepo.updateProperty(id, {
    status: body.status,
    isSponsored:
      typeof body.isSponsored === "boolean" ? body.isSponsored : undefined,
  });

  if (!updatedProperty) {
    return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
  }
  return NextResponse.json({ property: updatedProperty });
}

async function handleDELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  const { id } = await context.params;
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Connectez-vous pour supprimer ce bien." }, { status: 401 });
  }
  const property = await pgRepo.findPropertyById(id);
  if (!property) {
    return NextResponse.json({ error: "Bien introuvable" }, { status: 404 });
  }
  const agency = user.role === "admin" ? null : await pgRepo.findAgencyByOwnerId(user.id);
  if (user.role !== "admin" && agency?.id !== property.agencyId) {
    return NextResponse.json({ error: "Vous ne pouvez supprimer que vos propres biens." }, { status: 403 });
  }
  await pgRepo.deleteProperty(id);
  return NextResponse.json({ ok: true });
}

// Pages publiques (annonces, profils, accueil, plan du site) régénérées après chaque modification réussie.
export const PATCH = withPublicRefresh(handlePATCH);
export const DELETE = withPublicRefresh(handleDELETE);
