import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/3gpp"];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 100 * 1024 * 1024;

/**
 * Envoi direct navigateur → Vercel Blob (photos et vidéos du téléphone).
 * Le serveur ne fait que délivrer un jeton court, limité au compte vendeur connecté,
 * aux types de fichiers autorisés et à un dossier propre à l'utilisateur.
 */
export async function POST(request: Request) {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    return NextResponse.json({ error: "L’envoi de fichiers n’est pas configuré." }, { status: 503 });
  }
  let body: HandleUploadBody;
  try {
    body = (await request.json()) as HandleUploadBody;
  } catch {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const user = await getSessionUser();
        if (!user) throw new Error("Connectez-vous pour envoyer un fichier.");
        if (user.role !== "seller" && user.role !== "agency" && user.role !== "client" && user.role !== "admin") {
          throw new Error("Compte non autorisé.");
        }
        const isVideo = /\.(mp4|mov|webm|3gp)$/i.test(pathname);
        if (!pathname.startsWith(`u/${user.id}/`)) {
          throw new Error("Chemin d’envoi invalide.");
        }
        if (isVideo && user.role === "client") {
          throw new Error("L’envoi de vidéos est réservé aux vendeurs.");
        }
        return {
          allowedContentTypes: isVideo ? VIDEO_TYPES : IMAGE_TYPES,
          maximumSizeInBytes: isVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES,
          addRandomSuffix: true,
          cacheControlMaxAge: 60 * 60 * 24 * 365,
          tokenPayload: JSON.stringify({ userId: user.id }),
        };
      },
      onUploadCompleted: async () => {
        // Rien à faire : l'URL est enregistrée quand l'annonce ou le profil est publié.
      },
    });
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Envoi impossible." },
      { status: 400 }
    );
  }
}
