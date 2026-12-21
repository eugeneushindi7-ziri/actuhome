"use client";

import { upload } from "@vercel/blob/client";

export type UploadProgress = (percent: number) => void;

function extensionFor(file: File): string {
  const fromName = file.name.split(".").pop()?.toLowerCase();
  if (fromName && /^(jpe?g|png|webp|mp4|mov|webm|3gp)$/.test(fromName)) return fromName === "jpeg" ? "jpg" : fromName;
  const map: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "video/mp4": "mp4",
    "video/quicktime": "mov",
    "video/webm": "webm",
    "video/3gpp": "3gp",
  };
  return map[file.type] ?? "bin";
}

/**
 * Envoie un fichier (photo ou vidéo) directement depuis l'appareil vers le stockage,
 * en plusieurs morceaux pour résister aux connexions faibles. Renvoie l'URL publique HTTPS.
 */
export async function uploadMediaFile(
  file: Blob & { name?: string; type: string },
  userId: string,
  folder: "properties" | "stories" | "profiles" | "videos",
  onProgress?: UploadProgress,
  abortSignal?: AbortSignal
): Promise<string> {
  const asFile = file instanceof File ? file : new File([file], `media.${extensionFor(file as File)}`, { type: file.type });
  const pathname = `u/${userId}/${folder}/${Date.now()}.${extensionFor(asFile)}`;
  const result = await upload(pathname, asFile, {
    access: "public",
    handleUploadUrl: "/api/uploads",
    contentType: asFile.type,
    multipart: asFile.size > 5 * 1024 * 1024,
    abortSignal,
    onUploadProgress: onProgress ? ({ percentage }) => onProgress(Math.round(percentage)) : undefined,
  });
  return result.url;
}

/** Fichier image prêt à envoyer, avec le bon type (WebP ou JPEG) selon la compression obtenue. */
export function imageBlobToFile(blob: Blob, baseName: string): File {
  const type = blob.type === "image/webp" || blob.type === "image/png" ? blob.type : "image/jpeg";
  const ext = type === "image/webp" ? "webp" : type === "image/png" ? "png" : "jpg";
  return new File([blob], `${baseName}.${ext}`, { type });
}

/** Convertit une image « data: » (compressée dans le navigateur) en fichier envoyable. */
export async function dataUrlToBlob(dataUrl: string): Promise<Blob> {
  const response = await fetch(dataUrl);
  return response.blob();
}
