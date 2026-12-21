import { put } from "@vercel/blob";
import { NEWS_USER_AGENT } from "@/lib/news/http";

/**
 * Copie de l'image d'un article dans le stockage d'ActuHome (Vercel Blob), uniquement pour les sources
 * dont l'administrateur a activé « Afficher les images de la source » (accord du média requis).
 * Avantages : l'image reste affichée même si le média la déplace, et elle est servie par le CDN d'ActuHome.
 */

const MAX_IMAGE_BYTES = 2_500_000;
const TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "image/gif": "gif",
};

export function isImageStorageConfigured(): boolean {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN);
}

/** Retourne l'adresse de la copie, ou null si l'image est absente, trop lourde, d'un format refusé ou injoignable. */
export async function copyNewsImage(articleId: string, imageUrl: string): Promise<string | null> {
  if (!isImageStorageConfigured()) return null;
  let source: URL;
  try {
    source = new URL(imageUrl);
    if (source.protocol !== "https:" && source.protocol !== "http:") return null;
  } catch {
    return null;
  }
  try {
    const response = await fetch(source, {
      headers: { "user-agent": NEWS_USER_AGENT, accept: "image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8" },
      signal: AbortSignal.timeout(15_000),
      redirect: "follow",
    });
    if (!response.ok) return null;
    const contentType = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    const extension = TYPES[contentType];
    if (!extension) return null;
    if (Number(response.headers.get("content-length") ?? 0) > MAX_IMAGE_BYTES) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) return null;
    const blob = await put(`news/${articleId}.${extension}`, buffer, {
      access: "public",
      contentType,
      addRandomSuffix: true,
      cacheControlMaxAge: 31_536_000,
    });
    return blob.url;
  } catch (error) {
    console.warn("Copie d'image d'actualité impossible.", error instanceof Error ? error.message : error);
    return null;
  }
}
