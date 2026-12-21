import { NextResponse } from "next/server";
import { isSameOriginRequest } from "@/lib/auth";
import { classifySource, deviceOf, isBotUserAgent, pageGroup } from "@/lib/audience";
import { recordVisit } from "@/lib/audience-repo";
import { SITE_HOSTS } from "@/lib/site-url";

/**
 * Compte une page vue (mesure d'audience sans cookie). Ne stocke que des totaux journaliers :
 * l'adresse IP sert uniquement, en mémoire, à limiter les abus et n'est jamais enregistrée.
 */
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 60;
const recent = new Map<string, { startedAt: number; count: number }>();

function allow(req: Request): boolean {
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "inconnu";
  const now = Date.now();
  const entry = recent.get(ip);
  if (!entry || now - entry.startedAt >= WINDOW_MS) {
    if (recent.size > 5000) recent.clear();
    recent.set(ip, { startedAt: now, count: 1 });
    return true;
  }
  entry.count += 1;
  return entry.count <= MAX_PER_WINDOW;
}

const ok = () => new NextResponse(null, { status: 204 });

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  const ua = req.headers.get("user-agent");
  if (isBotUserAgent(ua) || !allow(req)) return ok();

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 2048) return ok();
    body = JSON.parse(raw);
  } catch {
    return ok();
  }
  const path = typeof body.path === "string" ? body.path.slice(0, 300) : "";
  const group = pageGroup(path);
  if (!group) return ok();

  const entry = body.entry === true;
  const source = entry
    ? classifySource({
        referrer: typeof body.referrer === "string" ? body.referrer.slice(0, 500) : "",
        utmSource: typeof body.utm === "string" ? body.utm.slice(0, 60) : "",
        isApp: /ActuHomeApp\//.test(ua ?? ""),
        ownHosts: [...SITE_HOSTS, new URL(req.url).hostname],
      })
    : { kind: "internal" as const, source: "ActuHome" };

  try {
    await recordVisit({ pageGroup: group, source, device: deviceOf(ua), entry });
  } catch (error) {
    console.error("Mesure d'audience indisponible.", error);
  }
  return ok();
}
