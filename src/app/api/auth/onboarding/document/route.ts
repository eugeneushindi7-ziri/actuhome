import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

const MAX_FILE_SIZE = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png"]);

function matchesFileSignature(type: string, bytes: Uint8Array): boolean {
  if (type === "application/pdf") {
    return String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-";
  }
  if (type === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  return (
    type === "image/png" &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  );
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Session expirée." }, { status: 401 });
    }
    const formData = await req.formData();
    const entry = formData.get("file");
    if (!(entry instanceof File)) {
      return NextResponse.json({ error: "Choisissez un justificatif." }, { status: 400 });
    }
    if (
      entry.size === 0 ||
      entry.size > MAX_FILE_SIZE ||
      !ALLOWED_TYPES.has(entry.type)
    ) {
      return NextResponse.json(
        { error: "Format ou taille du justificatif invalide (PDF, JPG ou PNG, 2 Mo max)." },
        { status: 400 }
      );
    }

    const content = Buffer.from(await entry.arrayBuffer());
    if (!matchesFileSignature(entry.type, content)) {
      return NextResponse.json({ error: "Le contenu du fichier est invalide." }, { status: 400 });
    }
    const fileName = entry.name
      .replace(/[\r\n/\\"]/g, "_")
      .slice(0, 160);
    const saved = await pgRepo.saveOnboardingDocument(
      userId,
      fileName || `justificatif-${crypto.randomUUID()}`,
      entry.type,
      content
    );
    return NextResponse.json(saved, { status: 201 });
  } catch (error) {
    console.error("Échec du téléversement du justificatif d'onboarding.", error);
    return NextResponse.json(
      { error: "Impossible d'enregistrer le justificatif." },
      { status: 500 }
    );
  }
}

export async function GET(req: Request) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: "Session expirée." }, { status: 401 });
    }
    const id = new URL(req.url).searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Justificatif introuvable." }, { status: 400 });
    }
    const document = await pgRepo.getOnboardingDocument(userId, id);
    if (!document) {
      return NextResponse.json({ error: "Justificatif introuvable." }, { status: 404 });
    }
    return new Response(new Uint8Array(document.content), {
      headers: {
        "Content-Type": document.contentType,
        "Content-Disposition": `attachment; filename="${document.fileName}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Échec du téléchargement du justificatif d'onboarding.", error);
    return NextResponse.json(
      { error: "Impossible de télécharger le justificatif." },
      { status: 500 }
    );
  }
}
