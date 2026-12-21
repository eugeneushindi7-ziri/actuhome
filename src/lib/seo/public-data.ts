import { cache } from "react";
import { readDatabase } from "@/lib/server-store";
import type { Agency, AgencyReview, Property } from "@/types/actuhome";

/**
 * Données publiques lues côté serveur (rendu HTML, sitemap, données structurées).
 * Vue « visiteur anonyme » : jamais de données propres à un compte. Une seule lecture par requête.
 */
export const getPublicSnapshot = cache(async () => {
  try {
    return await readDatabase(null);
  } catch (error) {
    // Compilation sans base (poste local) : pages générées vides puis régénérées en ligne.
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    // En ligne : l'erreur remonte, pour que la version déjà en cache reste servie
    // au lieu d'une fausse page « introuvable » ou d'un plan du site vide.
    throw error;
  }
});

/** Annonce publiable : l'annonceur n'est pas suspendu et l'annonce n'est pas suspendue. */
export async function getPublicProperty(id: string): Promise<{ property: Property; agency: Agency | null } | null> {
  const db = await getPublicSnapshot();
  const property = db?.properties.find((p) => p.id === id);
  if (!db || !property || property.status === "suspended") return null;
  const agency = db.agencies.find((a) => a.id === property.agencyId) ?? null;
  if (agency?.isSuspended) return null;
  return { property, agency };
}

export async function getPublicAgency(
  slug: string
): Promise<{ agency: Agency; properties: Property[]; reviews: AgencyReview[] } | null> {
  const db = await getPublicSnapshot();
  const agency = db?.agencies.find((a) => a.slug === slug);
  if (!db || !agency || agency.isSuspended) return null;
  return {
    agency,
    properties: db.properties.filter((p) => p.agencyId === agency.id && p.status === "active"),
    reviews: db.reviews.filter((r) => r.agencyId === agency.id),
  };
}

/** Annonces actives d'annonceurs actifs : ce qui peut être proposé aux moteurs de recherche. */
export async function getIndexableProperties(): Promise<Property[]> {
  const db = await getPublicSnapshot();
  if (!db) return [];
  const suspended = new Set(db.agencies.filter((a) => a.isSuspended).map((a) => a.id));
  return db.properties.filter((p) => p.status === "active" && !suspended.has(p.agencyId));
}

export async function getIndexableAgencies(): Promise<Agency[]> {
  const db = await getPublicSnapshot();
  return db ? db.agencies.filter((a) => !a.isSuspended) : [];
}
