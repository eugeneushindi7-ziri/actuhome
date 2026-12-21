import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { CANONICAL_SITE_URL } from "@/lib/site-url";
import { submitToIndexNow } from "@/lib/seo/indexnow";
import { readDatabase } from "@/lib/server-store";
import { absoluteUrl, agencyPath } from "@/lib/seo/structured-data";
import { categoryPath, cityPath, CATEGORIES, type Intent } from "@/lib/seo/listing-pages";

/**
 * Après une modification réussie (annonce publiée, modifiée, vendue, supprimée ; profil vendeur
 * modifié ; compte suspendu…), les pages publiques mises en cache sont régénérées à la visite suivante :
 * pas besoin d'attendre l'expiration du cache (5 min pour les annonces, 1 h pour l'accueil).
 */
export function refreshPublicPages() {
  try {
    revalidatePath("/biens/[id]", "page");
    revalidatePath("/agences/[slug]", "page");
    revalidatePath("/immobilier/[ville]", "page");
    revalidatePath("/louer/[type]/[ville]", "page");
    revalidatePath("/acheter/[type]/[ville]", "page");
    revalidatePath("/");
    revalidatePath("/a-propos");
    revalidatePath("/sitemap.xml");
    revalidatePath("/llms.txt");
  } catch (error) {
    console.error("Rafraîchissement des pages publiques impossible.", error);
  }
}

const PROPERTY_ID = /^\/api\/properties\/([0-9a-f-]{36})$/i;

/** Adresses publiques touchées par une modification d'annonce : l'annonce, sa ville, ses catégories, l'accueil. */
async function changedUrls(propertyId: string | undefined): Promise<string[]> {
  const urls = [`${CANONICAL_SITE_URL}/`];
  if (!propertyId) return urls;
  urls.push(`${CANONICAL_SITE_URL}/biens/${propertyId}`);
  const db = await readDatabase(null).catch(() => null);
  const property = db?.properties.find((p) => p.id === propertyId);
  if (!db || !property || !property.city.trim()) return urls;
  const agency = db.agencies.find((a) => a.id === property.agencyId);
  if (agency) urls.push(absoluteUrl(agencyPath(agency))!);
  urls.push(absoluteUrl(cityPath(property.city))!);
  for (const intent of ["louer", "acheter"] as Intent[]) {
    for (const c of CATEGORIES[intent]) {
      if (c.match(property)) urls.push(absoluteUrl(categoryPath(intent, c.slug, property.city))!);
    }
  }
  return urls;
}

async function propertyIdFrom(request: unknown, response: Response): Promise<string | undefined> {
  if (!(request instanceof Request)) return undefined;
  const path = new URL(request.url).pathname;
  const fromPath = path.match(PROPERTY_ID)?.[1];
  if (fromPath) return fromPath;
  if (path === "/api/properties" && request.method === "POST") {
    const body = (await response.clone().json().catch(() => null)) as { property?: { id?: unknown } } | null;
    return typeof body?.property?.id === "string" ? body.property.id : undefined;
  }
  return undefined;
}

type Handler<A extends unknown[]> = (...args: A) => Promise<Response>;

/**
 * Enveloppe une route API : si la réponse est un succès, rafraîchit les pages publiques puis,
 * après l'envoi de la réponse (sans ralentir l'utilisateur), prévient IndexNow pour les annonces.
 */
export function withPublicRefresh<A extends unknown[]>(handler: Handler<A>): Handler<A> {
  return async (...args: A) => {
    const response = await handler(...args);
    if (response.ok) {
      refreshPublicPages();
      const propertyId = await propertyIdFrom(args[0], response);
      if (propertyId) {
        try {
          after(async () => submitToIndexNow(await changedUrls(propertyId)));
        } catch {
          // Hors d'une requête (tests) : pas d'envoi.
        }
      }
    }
    return response;
  };
}
