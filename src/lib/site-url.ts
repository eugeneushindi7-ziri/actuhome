/** Adresses officielles d'ActuHome. actuhome.com est l'adresse principale ; actuhome.vercel.app reste active. */
export const CANONICAL_SITE_URL = "https://actuhome.com";

export const SITE_HOSTS = new Set(["actuhome.com", "www.actuhome.com", "actuhome.vercel.app"]);

/**
 * Adresse par laquelle passe la connexion Google : c'est celle enregistrée dans la console Google.
 * Depuis une autre adresse officielle, la connexion y transite puis revient avec un code à usage unique.
 */
export const GOOGLE_OAUTH_ORIGIN = (process.env.GOOGLE_OAUTH_ORIGIN || "https://actuhome.vercel.app").replace(/\/$/, "");

/** Cookie : adresse ActuHome où ramener l'utilisateur après Google (si différente de GOOGLE_OAUTH_ORIGIN). */
export const GOOGLE_RETURN_HOST_COOKIE = "actuhome_google_return";

/**
 * Renvoie l'origine de la requête si c'est une adresse officielle d'ActuHome en HTTPS, sinon null.
 * Sert par exemple à faire revenir un paiement sur la même adresse que celle où l'utilisateur est connecté.
 */
export function trustedSiteOrigin(requestUrl: string): string | null {
  try {
    const url = new URL(requestUrl);
    return url.protocol === "https:" && SITE_HOSTS.has(url.hostname) ? url.origin : null;
  } catch {
    return null;
  }
}
