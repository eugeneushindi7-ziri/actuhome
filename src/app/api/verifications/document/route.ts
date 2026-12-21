import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";

export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "admin") {
    return NextResponse.json({ error: "Accès réservé à l’administration." }, { status: 403 });
  }
  const id = new URL(req.url).searchParams.get("id")?.trim();
  if (!id || id.length > 128) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 400 });
  }
  const document = await pgRepo.getPrivateVerificationDocument(id, user.id, true);
  if (!document) {
    return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
  }
  const contentType = String(document.content_type);
  if (!["application/pdf", "image/jpeg", "image/png"].includes(contentType)) {
    return NextResponse.json({ error: "Type de document non pris en charge." }, { status: 415 });
  }
  if (!Buffer.isBuffer(document.content)) {
    console.error("Document de vérification retourné dans un format inattendu.", { id });
    return NextResponse.json({ error: "Impossible de lire le document." }, { status: 500 });
  }
  const fileName = String(document.file_name)
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/[\u0000-\u001f\u007f"\\]/g, "_")
    .slice(0, 180);
  return new Response(new Uint8Array(document.content), {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox",
    },
  });
}
