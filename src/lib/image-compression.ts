/**
 * Compression d'image côté client via Canvas API.
 * Réduit le poids et les dimensions avant upload vers Supabase Storage ou stockage local.
 */
export async function compressImageFile(
  file: File,
  options: { maxWidth?: number; maxHeight?: number; quality?: number; format?: "webp" | "jpeg" } = {}
): Promise<{ dataUrl: string; originalSizeKb: number; compressedSizeKb: number }> {
  const { maxWidth = 1280, maxHeight = 1280, quality = 0.75, format = "webp" } = options;
  const originalSizeKb = Math.round(file.size / 1024);

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Impossible de lire le fichier image."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format d'image invalide."));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxWidth || height > maxHeight) {
          const ratio = Math.min(maxWidth / width, maxHeight / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Contexte canvas indisponible."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        // WebP : environ 30 % plus léger que JPEG à qualité égale. Si le navigateur ne sait pas
        // l'encoder (il renvoie alors du PNG), on revient au JPEG.
        let dataUrl = format === "webp" ? canvas.toDataURL("image/webp", quality) : "";
        if (!dataUrl.startsWith("data:image/webp")) dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64Length = dataUrl.split(",")[1]?.length ?? 0;
        const compressedSizeKb = Math.max(1, Math.round((base64Length * 3) / 4 / 1024));
        resolve({ dataUrl, originalSizeKb, compressedSizeKb });
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
