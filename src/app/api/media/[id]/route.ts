import { NextResponse } from "next/server";
import { pgRepo } from "@/lib/postgres-db";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Média introuvable" }, { status: 404 });
  }
  const asset = await pgRepo.getMediaAsset(id);
  if (!asset || !ALLOWED_TYPES.has(asset.contentType)) {
    return NextResponse.json({ error: "Média introuvable" }, { status: 404 });
  }
  return new NextResponse(new Uint8Array(asset.content), {
    status: 200,
    headers: {
      "Content-Type": asset.contentType,
      "Content-Length": String(asset.content.length),
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
