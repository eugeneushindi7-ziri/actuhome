import { NextResponse } from "next/server";
import { getSessionUserId, isSameOriginRequest } from "@/lib/auth";
import { pgRepo } from "@/lib/postgres-db";
import { AnalyticsEvent } from "@/types/actuhome";

const EVENT_TYPES = new Set<AnalyticsEvent["eventType"]>([
  "property_view",
  "detail_click",
  "whatsapp_click",
  "story_view",
  "story_whatsapp_click",
  "reel_view",
  "share_click",
  "ad_impression",
]);
const SOURCES = new Set([
  "feed",
  "story",
  "reel",
  "map",
  "detail",
  "profile",
]);
const MAX_EVENTS_PER_MINUTE = 120;
const RATE_LIMIT_WINDOW_MS = 60_000;
const analyticsRequests = new Map<string, { startedAt: number; count: number }>();

function isEventType(value: unknown): value is AnalyticsEvent["eventType"] {
  return typeof value === "string" && EVENT_TYPES.has(value as AnalyticsEvent["eventType"]);
}

function allowAnalyticsRequest(req: Request): boolean {
  const forwardedFor = req.headers.get("x-forwarded-for");
  const clientIp =
    req.headers.get("x-real-ip") ||
    (forwardedFor ? forwardedFor.split(",")[0].trim() : "unknown");
  const now = Date.now();
  const current = analyticsRequests.get(clientIp);

  if (!current || now - current.startedAt >= RATE_LIMIT_WINDOW_MS) {
    analyticsRequests.set(clientIp, { startedAt: now, count: 1 });
    if (analyticsRequests.size > 2000) {
      for (const [key, value] of analyticsRequests) {
        if (now - value.startedAt >= RATE_LIMIT_WINDOW_MS) {
          analyticsRequests.delete(key);
        }
      }
    }
    return true;
  }
  if (current.count >= MAX_EVENTS_PER_MINUTE) return false;
  current.count += 1;
  return true;
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Requête non autorisée." }, { status: 403 });
  }
  if (!allowAnalyticsRequest(req)) {
    return NextResponse.json(
      { error: "Trop d'événements. Veuillez réessayer dans une minute." },
      { status: 429 }
    );
  }

  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > 4096) {
      return NextResponse.json({ error: "Événement trop volumineux." }, { status: 413 });
    }
    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Corps JSON invalide." }, { status: 400 });
    }
    if (
      !parsedBody ||
      typeof parsedBody !== "object" ||
      Array.isArray(parsedBody)
    ) {
      return NextResponse.json({ error: "Événement analytics invalide." }, { status: 400 });
    }
    const body = parsedBody as Record<string, unknown>;
    const { eventType } = body;
    const propertyId =
      typeof body.propertyId === "string" ? body.propertyId.trim() : "";
    const storyId =
      typeof body.storyId === "string" ? body.storyId.trim() : "";
    if (
      body.source !== undefined &&
      (typeof body.source !== "string" || !SOURCES.has(body.source))
    ) {
      return NextResponse.json({ error: "Source analytics invalide." }, { status: 400 });
    }
    const source = typeof body.source === "string" ? body.source : "feed";

    if (
      !isEventType(eventType) ||
      propertyId.length > 120 ||
      storyId.length > 120
    ) {
      return NextResponse.json({ error: "Événement analytics invalide." }, { status: 400 });
    }

    const propertyEvents = new Set([
      "property_view",
      "detail_click",
      "whatsapp_click",
      "reel_view",
    ]);
    const storyEvents = new Set(["story_view", "story_whatsapp_click"]);
    if (
      (propertyEvents.has(eventType) && (!propertyId || storyId)) ||
      (storyEvents.has(eventType) &&
        (!storyId || (eventType === "story_view" && propertyId))) ||
      (eventType === "share_click" && !propertyId && !storyId) ||
      (eventType === "ad_impression" && Boolean(propertyId) === Boolean(storyId))
    ) {
      return NextResponse.json(
        { error: "La cible ne correspond pas au type d'événement." },
        { status: 400 }
      );
    }

    const result = await pgRepo.recordAnalyticsEvent({
      eventType,
      propertyId: propertyId || undefined,
      storyId: storyId || undefined,
      source,
      userId: (await getSessionUserId()) ?? undefined,
    });
    if (!result.accepted) {
      return NextResponse.json({ error: "Annonce ou story indisponible." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Erreur analytics" }, { status: 500 });
  }
}
