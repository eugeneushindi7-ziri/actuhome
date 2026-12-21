import webpush from "web-push";
import { newsDb } from "@/lib/news/schema";
import type { Property } from "@/types/actuhome";

export type PushSubscriptionInput = {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
};

let tableReady: Promise<void> | null = null;

async function ensurePushTable(): Promise<void> {
  if (!tableReady) {
    tableReady = (async () => {
      const pool = await newsDb();
      await pool.query(
        `CREATE TABLE IF NOT EXISTS push_subscriptions (
          endpoint TEXT PRIMARY KEY,
          p256dh TEXT NOT NULL,
          auth TEXT NOT NULL,
          user_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )`
      );
    })().catch((err: unknown) => {
      tableReady = null;
      throw err;
    });
  }
  await tableReady;
}

function configureVapid(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:contact@actuhome.com";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

export async function savePushSubscription(
  sub: PushSubscriptionInput,
  userId?: string | null
): Promise<void> {
  await ensurePushTable();
  const pool = await newsDb();
  await pool.query(
    `INSERT INTO push_subscriptions (endpoint, p256dh, auth, user_id, updated_at)
     VALUES ($1, $2, $3, $4, NOW())
     ON CONFLICT (endpoint) DO UPDATE SET
       p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth,
       user_id = COALESCE(EXCLUDED.user_id, push_subscriptions.user_id),
       updated_at = NOW()`,
    [sub.endpoint, sub.keys.p256dh, sub.keys.auth, userId ?? null]
  );
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  await ensurePushTable();
  const pool = await newsDb();
  await pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [endpoint]);
}

export async function broadcastNewPropertyPush(property: Property): Promise<void> {
  if (!configureVapid()) return;
  await ensurePushTable();
  const pool = await newsDb();

  const res = await pool.query<{ endpoint: string; p256dh: string; auth: string }>(
    "SELECT endpoint, p256dh, auth FROM push_subscriptions"
  );
  if (res.rows.length === 0) return;

  const priceFormatted = Number.isFinite(property.price)
    ? `${property.price.toLocaleString("fr-FR")} ${property.currency}`
    : "";
  const location = property.neighborhood
    ? `${property.neighborhood}, ${property.city}`
    : property.city;

  const payload = JSON.stringify({
    title: `Nouveau bien à ${property.city}`,
    body: priceFormatted
      ? `${property.title} • ${priceFormatted} (${location})`
      : `${property.title} (${location})`,
    icon: "/actuhome-icone-192.png?v=2",
    badge: "/favicon-32.png?v=2",
    url: `/biens/${property.id}`,
    tag: `property-${property.id}`,
  });

  await Promise.allSettled(
    res.rows.map(async (row) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: row.endpoint,
            keys: { p256dh: row.p256dh, auth: row.auth },
          },
          payload,
          { TTL: 60 * 60 * 24 }
        );
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await removePushSubscription(row.endpoint).catch(() => undefined);
        }
      }
    })
  );
}
