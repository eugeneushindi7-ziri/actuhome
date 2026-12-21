import { NextResponse } from "next/server";

/**
 * Relais de tuiles OpenStreetMap avec cache CDN.
 * Chaque tuile n'est demandée qu'une fois à OSM puis servie depuis le cache de Vercel
 * (conforme à la politique d'usage des tuiles OSM : cache, User-Agent identifiable).
 */
const UPSTREAM = process.env.MAP_TILE_UPSTREAM || "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const CACHE = "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ z: string; x: string; y: string }> }
) {
  const { z, x, y } = await params;
  const zoom = Number(z);
  const col = Number(x);
  const row = Number(String(y).replace(/\.png$/, ""));
  const max = 2 ** zoom;
  if (
    !Number.isInteger(zoom) || zoom < 0 || zoom > 19 ||
    !Number.isInteger(col) || col < 0 || col >= max ||
    !Number.isInteger(row) || row < 0 || row >= max
  ) {
    return NextResponse.json({ error: "Tuile invalide." }, { status: 400 });
  }
  const url = UPSTREAM.replace("{z}", String(zoom)).replace("{x}", String(col)).replace("{y}", String(row));
  try {
    const upstream = await fetch(url, {
      headers: {
        "User-Agent": "ActuHome/1.0 (+https://actuhome.com)",
        Referer: "https://actuhome.com/",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) {
      return new NextResponse(null, { status: upstream.status === 404 ? 404 : 502 });
    }
    return new NextResponse(await upstream.arrayBuffer(), {
      headers: {
        "Content-Type": upstream.headers.get("content-type") || "image/png",
        "Cache-Control": CACHE,
      },
    });
  } catch {
    return new NextResponse(null, { status: 504 });
  }
}
