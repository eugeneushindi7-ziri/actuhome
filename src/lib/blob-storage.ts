import { del, list } from "@vercel/blob";

/**
 * Nettoyage des fichiers envoyés vers Vercel Blob.
 * Seuls les fichiers rangés dans le dossier du propriétaire (u/<userId>/…) sont supprimés :
 * une URL appartenant à un autre compte n'est jamais touchée.
 */

function isBlobConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

export function isOwnedBlobUrl(url: string, ownerUserId: string): boolean {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".public.blob.vercel-storage.com") &&
      parsed.pathname.startsWith(`/u/${ownerUserId}/`)
    );
  } catch {
    return false;
  }
}

export async function deleteOwnedBlobs(urls: string[], ownerUserId: string | null): Promise<void> {
  if (!ownerUserId || !isBlobConfigured()) return;
  const owned = urls.filter((url) => typeof url === "string" && isOwnedBlobUrl(url, ownerUserId));
  if (owned.length === 0) return;
  try {
    await del(owned);
  } catch (error) {
    // Un échec de nettoyage ne doit jamais bloquer l'action de l'utilisateur.
    console.error("Nettoyage des fichiers Blob impossible.", error);
  }
}

/** Supprime tous les fichiers d'un compte (suppression définitive du compte). */
export async function deleteAllUserBlobs(userId: string): Promise<void> {
  if (!isBlobConfigured() || !userId) return;
  try {
    let cursor: string | undefined;
    do {
      const page = await list({ prefix: `u/${userId}/`, cursor, limit: 1000 });
      if (page.blobs.length > 0) {
        await del(page.blobs.map((blob) => blob.url));
      }
      cursor = page.hasMore ? page.cursor : undefined;
    } while (cursor);
  } catch (error) {
    console.error("Suppression des fichiers du compte impossible.", error);
  }
}
