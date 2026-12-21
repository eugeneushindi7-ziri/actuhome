import { CANONICAL_SITE_URL } from "@/lib/site-url";

/**
 * IndexNow : prévient Bing (et Yandex, Seznam, Naver…) qu'une page publique a changé, pour qu'elle soit
 * relue en quelques heures. Gratuit. Seules des adresses publiques d'actuhome.com sont envoyées.
 * La clé est publique par conception : elle est servie à la racine du site (fichier <clé>.txt).
 */
export const INDEXNOW_KEY = "a8149a126beb1e9b8a0149c5dd619460";
const ENDPOINT = "https://api.indexnow.org/indexnow";

/** Seulement depuis le site en ligne : jamais depuis un poste de développement ou une préversion. */
export function isIndexNowEnabled(): boolean {
  return process.env.VERCEL_ENV === "production" && process.env.INDEXNOW_DISABLED !== "1";
}

export function indexNowPayload(urls: string[]) {
  const host = new URL(CANONICAL_SITE_URL).host;
  const unique = [...new Set(urls)].filter((u) => {
    try {
      return new URL(u).host === host;
    } catch {
      return false;
    }
  });
  return {
    host,
    key: INDEXNOW_KEY,
    keyLocation: `${CANONICAL_SITE_URL}/${INDEXNOW_KEY}.txt`,
    urlList: unique.slice(0, 10_000),
  };
}

export async function submitToIndexNow(urls: string[]): Promise<void> {
  if (!isIndexNowEnabled()) return;
  const payload = indexNowPayload(urls);
  if (payload.urlList.length === 0) return;
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(8000),
    });
    // 200 et 202 = accepté. Un échec n'a aucune conséquence pour l'utilisateur.
    if (!response.ok && response.status !== 202) {
      console.warn(`IndexNow a répondu ${response.status}.`);
    }
  } catch (error) {
    console.warn("IndexNow injoignable.", error instanceof Error ? error.message : error);
  }
}
