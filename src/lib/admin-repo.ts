import crypto from "crypto";
import type { PoolClient } from "pg";
import { ensurePgReady } from "@/lib/postgres-db";
import { isOwnerAdminEmail } from "@/lib/owner-admin";
import { DEFAULT_SITE_SETTINGS, normalizeSiteSettings, type SiteSettings } from "@/lib/site-settings";

type Row = Record<string, unknown>;

const iso = (value: unknown): string | null =>
  value ? new Date(value as string).toISOString() : null;

/* ------------------------------------------------------------------ */
/* Réglages du site                                                    */
/* ------------------------------------------------------------------ */

const globalSettings = globalThis as unknown as {
  __actuhomeSettings?: { value: SiteSettings; at: number };
};
const SETTINGS_TTL_MS = 15_000;

export async function getSiteSettings(): Promise<SiteSettings> {
  const cached = globalSettings.__actuhomeSettings;
  if (cached && Date.now() - cached.at < SETTINGS_TTL_MS) return cached.value;
  try {
    const pool = await ensurePgReady();
    const res = await pool.query<{ value: unknown }>(
      "SELECT value FROM app_settings WHERE key = 'site' LIMIT 1"
    );
    const value = normalizeSiteSettings(res.rows[0]?.value ?? {});
    globalSettings.__actuhomeSettings = { value, at: Date.now() };
    return value;
  } catch (error) {
    console.error("Réglages du site indisponibles, valeurs par défaut utilisées.", error);
    return cached?.value ?? DEFAULT_SITE_SETTINGS;
  }
}

export async function saveSiteSettings(input: unknown, adminId: string): Promise<SiteSettings> {
  const current = await getSiteSettings();
  const next = normalizeSiteSettings(input, current);
  const pool = await ensurePgReady();
  await pool.query(
    `INSERT INTO app_settings (key, value, updated_by, updated_at) VALUES ('site', $1::jsonb, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [JSON.stringify(next), adminId]
  );
  globalSettings.__actuhomeSettings = { value: next, at: Date.now() };
  return next;
}

/* ------------------------------------------------------------------ */
/* Journal d'audit                                                     */
/* ------------------------------------------------------------------ */

export async function recordAdminAction(params: {
  adminId: string;
  action: string;
  targetUserId?: string | null;
  targetLabel?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const pool = await ensurePgReady();
    await pool.query(
      `INSERT INTO admin_audit_log (id, admin_id, action, target_user_id, target_label, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [
        crypto.randomUUID(),
        params.adminId,
        params.action,
        params.targetUserId ?? null,
        (params.targetLabel ?? "").slice(0, 200),
        JSON.stringify(params.details ?? {}),
      ]
    );
  } catch (error) {
    console.error("Écriture du journal d'administration impossible.", error);
  }
}

export async function listAdminActions(limit = 50) {
  const pool = await ensurePgReady();
  const res = await pool.query<Row>(
    `SELECT id, action, target_user_id, target_label, details, created_at
     FROM admin_audit_log ORDER BY created_at DESC LIMIT $1`,
    [Math.min(200, Math.max(1, limit))]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    action: String(r.action),
    targetUserId: r.target_user_id ? String(r.target_user_id) : null,
    targetLabel: String(r.target_label || ""),
    details: (r.details ?? {}) as Record<string, unknown>,
    createdAt: iso(r.created_at),
  }));
}

/* ------------------------------------------------------------------ */
/* Statistiques et liste des utilisateurs                              */
/* ------------------------------------------------------------------ */

export async function getUserStats() {
  const pool = await ensurePgReady();
  const [users, growth, monetization] = await Promise.all([
    pool.query<Row>(
      `SELECT
         COUNT(*)::int AS total,
         COUNT(*) FILTER (WHERE role = 'client')::int AS clients,
         COUNT(*) FILTER (WHERE role IN ('seller', 'agency'))::int AS sellers,
         COUNT(*) FILTER (WHERE role = 'agency')::int AS agencies,
         COUNT(*) FILTER (WHERE role = 'seller')::int AS individuals,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS new_7d,
         COUNT(*) FILTER (WHERE created_at >= NOW() - INTERVAL '30 days')::int AS new_30d,
         COUNT(*) FILTER (WHERE last_login_at >= NOW() - INTERVAL '30 days')::int AS active_30d,
         COUNT(*) FILTER (WHERE suspended_until > NOW())::int AS suspended,
         COUNT(*) FILTER (WHERE marketing_opt_out = FALSE AND suspended_until IS NULL AND role <> 'admin')::int AS reachable
       FROM users`
    ),
    pool.query<Row>(
      `SELECT to_char(date_trunc('day', created_at AT TIME ZONE 'Africa/Kinshasa'), 'YYYY-MM-DD') AS day,
              COUNT(*)::int AS count
       FROM users WHERE created_at >= NOW() - INTERVAL '30 days'
       GROUP BY 1 ORDER BY 1`
    ),
    pool.query<Row>(
      `SELECT
         (SELECT COUNT(DISTINCT agency_id) FROM subscriptions
            WHERE status = 'active' AND plan IN ('badge', 'premium') AND starts_at <= NOW() AND ends_at > NOW())::int AS badges,
         (SELECT COUNT(DISTINCT agency_id) FROM subscriptions
            WHERE status = 'active' AND plan = 'premium' AND starts_at <= NOW() AND ends_at > NOW())::int AS premium,
         (SELECT COUNT(DISTINCT property_id) FROM promotions
            WHERE status = 'active' AND starts_at <= NOW() AND ends_at > NOW())::int AS boosts,
         (SELECT COUNT(*) FROM properties WHERE status = 'active')::int AS active_listings,
         (SELECT COUNT(*) FROM properties)::int AS listings`
    ),
  ]);
  return {
    ...(users.rows[0] ?? {}),
    ...(monetization.rows[0] ?? {}),
    growth: growth.rows.map((r) => ({ day: String(r.day), count: Number(r.count) })),
  } as Record<string, unknown> & { growth: Array<{ day: string; count: number }> };
}

export type AdminUserFilter = "all" | "client" | "seller" | "agency" | "suspended" | "badge" | "optout";

export async function listUsersForAdmin(params: {
  query?: string;
  filter?: AdminUserFilter;
  page?: number;
  pageSize?: number;
}) {
  const pool = await ensurePgReady();
  const pageSize = Math.min(50, Math.max(5, params.pageSize ?? 20));
  const page = Math.max(0, params.page ?? 0);
  const where: string[] = [];
  const values: unknown[] = [];
  const q = (params.query ?? "").trim().slice(0, 100);
  if (q) {
    values.push(`%${q.toLowerCase()}%`);
    const i = values.length;
    where.push(
      `(lower(u.email) LIKE $${i} OR lower(u.full_name) LIKE $${i} OR u.phone_whatsapp LIKE $${i} OR lower(COALESCE(a.name, '')) LIKE $${i})`
    );
  }
  switch (params.filter) {
    case "client":
      where.push("u.role = 'client'");
      break;
    case "seller":
      where.push("u.role = 'seller'");
      break;
    case "agency":
      where.push("u.role = 'agency'");
      break;
    case "suspended":
      where.push("u.suspended_until > NOW()");
      break;
    case "badge":
      where.push("a.is_verified = TRUE");
      break;
    case "optout":
      where.push("u.marketing_opt_out = TRUE");
      break;
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
  values.push(pageSize, page * pageSize);
  const res = await pool.query<Row>(
    `SELECT u.id, u.email, u.full_name, u.avatar_url, u.role, u.city, u.phone_whatsapp,
            u.created_at, u.last_login_at, u.suspended_until, u.suspension_reason, u.marketing_opt_out,
            u.auth_provider,
            a.id AS agency_id, a.name AS agency_name, a.slug AS agency_slug,
            COALESCE(a.is_verified, FALSE) AS is_verified,
            (SELECT COUNT(*) FROM properties p WHERE p.agency_id = a.id)::int AS listings,
            COUNT(*) OVER()::int AS total_count
     FROM users u
     LEFT JOIN LATERAL (
       SELECT * FROM agencies ag WHERE ag.owner_id = u.id ORDER BY ag.created_at LIMIT 1
     ) a ON TRUE
     ${whereSql}
     ORDER BY u.created_at DESC
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  );
  return {
    total: Number(res.rows[0]?.total_count ?? 0),
    page,
    pageSize,
    users: res.rows.map(mapAdminUser),
  };
}

function mapAdminUser(r: Row) {
  const suspendedUntil = iso(r.suspended_until);
  return {
    id: String(r.id),
    email: String(r.email),
    fullName: String(r.full_name || "Utilisateur"),
    avatarUrl: String(r.avatar_url || ""),
    role: isOwnerAdminEmail(String(r.email)) ? "admin" : String(r.role),
    city: String(r.city || ""),
    phone: String(r.phone_whatsapp || ""),
    authProvider: String(r.auth_provider || "email"),
    createdAt: iso(r.created_at),
    lastLoginAt: iso(r.last_login_at),
    suspendedUntil: suspendedUntil && new Date(suspendedUntil).getTime() > Date.now() ? suspendedUntil : null,
    suspensionReason: String(r.suspension_reason || ""),
    marketingOptOut: Boolean(r.marketing_opt_out),
    agencyId: r.agency_id ? String(r.agency_id) : null,
    agencyName: r.agency_name ? String(r.agency_name) : null,
    agencySlug: r.agency_slug ? String(r.agency_slug) : null,
    isVerified: Boolean(r.is_verified),
    listings: Number(r.listings ?? 0),
    isOwnerAdmin: isOwnerAdminEmail(String(r.email)),
  };
}

export type AdminUser = ReturnType<typeof mapAdminUser>;

export async function getAdminUser(userId: string): Promise<AdminUser | null> {
  const pool = await ensurePgReady();
  const res = await pool.query<Row>(
    `SELECT u.id, u.email, u.full_name, u.avatar_url, u.role, u.city, u.phone_whatsapp,
            u.created_at, u.last_login_at, u.suspended_until, u.suspension_reason, u.marketing_opt_out,
            u.auth_provider,
            a.id AS agency_id, a.name AS agency_name, a.slug AS agency_slug,
            COALESCE(a.is_verified, FALSE) AS is_verified,
            (SELECT COUNT(*) FROM properties p WHERE p.agency_id = a.id)::int AS listings
     FROM users u
     LEFT JOIN LATERAL (
       SELECT * FROM agencies ag WHERE ag.owner_id = u.id ORDER BY ag.created_at LIMIT 1
     ) a ON TRUE
     WHERE u.id = $1`,
    [userId]
  );
  return res.rows[0] ? mapAdminUser(res.rows[0]) : null;
}

export async function getAdminUserDetail(userId: string) {
  const user = await getAdminUser(userId);
  if (!user) return null;
  const pool = await ensurePgReady();
  const [properties, subscriptions, promotions, payments] = await Promise.all([
    user.agencyId
      ? pool.query<Row>(
          `SELECT p.id, p.title, p.status, p.city, p.created_at,
                  EXISTS (SELECT 1 FROM promotions pr WHERE pr.property_id = p.id AND pr.status = 'active'
                          AND pr.starts_at <= NOW() AND pr.ends_at > NOW()) AS boosted
           FROM properties p WHERE p.agency_id = $1 ORDER BY p.created_at DESC LIMIT 100`,
          [user.agencyId]
        )
      : Promise.resolve({ rows: [] as Row[] }),
    user.agencyId
      ? pool.query<Row>(
          `SELECT s.id, s.plan, s.starts_at, s.ends_at, py.payment_method
           FROM subscriptions s JOIN payments py ON py.id = s.payment_id
           WHERE s.agency_id = $1 AND s.status = 'active' AND s.ends_at > NOW()
           ORDER BY s.ends_at DESC`,
          [user.agencyId]
        )
      : Promise.resolve({ rows: [] as Row[] }),
    user.agencyId
      ? pool.query<Row>(
          `SELECT pr.id, pr.property_id, pr.ends_at, pr.starts_at, p.title, py.payment_method
           FROM promotions pr JOIN properties p ON p.id = pr.property_id
           LEFT JOIN payments py ON py.id = pr.payment_id
           WHERE pr.agency_id = $1 AND pr.status = 'active' AND pr.ends_at > NOW()
           ORDER BY pr.ends_at DESC`,
          [user.agencyId]
        )
      : Promise.resolve({ rows: [] as Row[] }),
    pool.query<Row>(
      `SELECT reference, offer_code, amount_cents, currency, status, payment_method, created_at
       FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`,
      [userId]
    ),
  ]);
  return {
    user,
    properties: properties.rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      status: String(r.status),
      city: String(r.city),
      boosted: Boolean(r.boosted),
      createdAt: iso(r.created_at),
    })),
    subscriptions: subscriptions.rows.map((r) => ({
      id: String(r.id),
      plan: String(r.plan),
      startsAt: iso(r.starts_at),
      endsAt: iso(r.ends_at),
      granted: r.payment_method === "admin_grant",
    })),
    promotions: promotions.rows.map((r) => ({
      id: String(r.id),
      propertyId: String(r.property_id),
      title: String(r.title),
      startsAt: iso(r.starts_at),
      endsAt: iso(r.ends_at),
      granted: r.payment_method === "admin_grant",
    })),
    payments: payments.rows.map((r) => ({
      reference: String(r.reference),
      offer: String(r.offer_code),
      amountCents: Number(r.amount_cents),
      currency: String(r.currency),
      status: String(r.status),
      method: String(r.payment_method),
      createdAt: iso(r.created_at),
    })),
  };
}

/* ------------------------------------------------------------------ */
/* Suspension                                                          */
/* ------------------------------------------------------------------ */

async function inTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const pool = await ensurePgReady();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function suspendUser(userId: string, until: Date, reason: string): Promise<void> {
  await inTransaction(async (client) => {
    await client.query(
      `UPDATE users SET suspended_until = $2, suspension_reason = $3 WHERE id = $1`,
      [userId, until.toISOString(), reason.slice(0, 500)]
    );
    // Les annonces et la page de l'agence sont masquées pendant la suspension.
    await client.query(`UPDATE agencies SET is_suspended = TRUE WHERE owner_id = $1`, [userId]);
    await client.query(`DELETE FROM sessions WHERE user_id = $1`, [userId]);
  });
}

export async function unsuspendUser(userId: string): Promise<void> {
  await inTransaction(async (client) => {
    await client.query(
      `UPDATE users SET suspended_until = NULL, suspension_reason = '' WHERE id = $1`,
      [userId]
    );
    await client.query(`UPDATE agencies SET is_suspended = FALSE WHERE owner_id = $1`, [userId]);
  });
}

/** Lève les suspensions arrivées à échéance et renvoie les comptes réactivés. */
export async function releaseExpiredSuspensions(): Promise<Array<{ id: string; email: string; fullName: string }>> {
  return inTransaction(async (client) => {
    const res = await client.query<Row>(
      `UPDATE users SET suspended_until = NULL, suspension_reason = ''
       WHERE suspended_until IS NOT NULL AND suspended_until <= NOW()
       RETURNING id, email, full_name`
    );
    const ids = res.rows.map((r) => String(r.id));
    if (ids.length) {
      await client.query(`UPDATE agencies SET is_suspended = FALSE WHERE owner_id = ANY($1::text[])`, [ids]);
    }
    return res.rows.map((r) => ({ id: String(r.id), email: String(r.email), fullName: String(r.full_name) }));
  });
}

/* ------------------------------------------------------------------ */
/* Badge, Premium et Boost offerts                                     */
/* ------------------------------------------------------------------ */

async function insertGrantPayment(
  client: PoolClient,
  params: { userId: string; agencyId: string; propertyId?: string | null; offerCode: string; adminId: string }
): Promise<string> {
  const id = crypto.randomUUID();
  const reference = `ADM-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
  await client.query(
    `INSERT INTO payments (id, user_id, agency_id, property_id, offer_code, amount_cents, currency, status,
                           reference, idempotency_key, payment_method, payment_provider, receipt, paid_at)
     VALUES ($1, $2, $3, $4, $5, 0, 'USD', 'paid', $6, $7, 'admin_grant', 'actuhome',
             jsonb_build_object('grantedBy', $8::text, 'grantedAt', NOW()), NOW())`,
    [id, params.userId, params.agencyId, params.propertyId ?? null, params.offerCode, reference, `admin-${id}`, params.adminId]
  );
  return id;
}

async function refreshAgencyBadge(client: PoolClient, agencyId: string): Promise<void> {
  await client.query(
    `UPDATE agencies SET is_verified =
       verification_status = 'approved' AND EXISTS (
         SELECT 1 FROM subscriptions subscription
         WHERE subscription.agency_id = agencies.id
           AND subscription.status = 'active'
           AND subscription.starts_at <= NOW()
           AND subscription.ends_at > NOW()
           AND subscription.plan IN ('badge', 'premium')
       )
     WHERE id = $1`,
    [agencyId]
  );
}

async function refreshSponsoredFlags(client: PoolClient, agencyId: string): Promise<void> {
  await client.query(
    `UPDATE properties p SET is_sponsored =
       EXISTS (
         SELECT 1 FROM promotions promotion
         WHERE promotion.property_id = p.id AND promotion.status = 'active'
           AND promotion.starts_at <= NOW() AND promotion.ends_at > NOW()
       ) OR EXISTS (
         SELECT 1 FROM ad_campaigns campaign
         WHERE campaign.property_id = p.id AND campaign.status = 'active'
           AND campaign.payment_status = 'paid'
           AND campaign.starts_at <= NOW() AND campaign.ends_at > NOW()
       )
     WHERE p.agency_id = $1`,
    [agencyId]
  );
}

export async function grantPlan(params: {
  adminId: string;
  userId: string;
  agencyId: string;
  plan: "badge" | "premium";
  endsAt: Date;
}): Promise<void> {
  await inTransaction(async (client) => {
    const paymentId = await insertGrantPayment(client, {
      userId: params.userId,
      agencyId: params.agencyId,
      offerCode: params.plan === "premium" ? "premium" : "badge_blue",
      adminId: params.adminId,
    });
    await client.query(
      `INSERT INTO subscriptions (id, user_id, agency_id, payment_id, plan, status, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, $5, 'active', NOW(), $6)`,
      [crypto.randomUUID(), params.userId, params.agencyId, paymentId, params.plan, params.endsAt.toISOString()]
    );
    // Décision de l'administration : le badge est accordé même après un ancien refus.
    await client.query(`UPDATE agencies SET verification_status = 'approved' WHERE id = $1`, [params.agencyId]);
    await refreshAgencyBadge(client, params.agencyId);
  });
}

export async function revokePlans(agencyId: string, plan: "badge" | "premium" | "all"): Promise<void> {
  await inTransaction(async (client) => {
    const plans = plan === "all" ? ["badge", "premium"] : [plan];
    const res = await client.query<Row>(
      `UPDATE subscriptions SET status = 'cancelled'
       WHERE agency_id = $1 AND status = 'active' AND plan = ANY($2::text[])
       RETURNING id`,
      [agencyId, plans]
    );
    const ids = res.rows.map((r) => String(r.id));
    if (ids.length) {
      await client.query(
        `UPDATE promotions SET status = 'cancelled' WHERE subscription_id = ANY($1::text[]) AND status = 'active'`,
        [ids]
      );
    }
    await refreshAgencyBadge(client, agencyId);
    await refreshSponsoredFlags(client, agencyId);
  });
}

export async function grantBoost(params: {
  adminId: string;
  userId: string;
  agencyId: string;
  propertyId: string;
  endsAt: Date;
}): Promise<{ title: string }> {
  return inTransaction(async (client) => {
    const property = await client.query<Row>(
      `SELECT id, title FROM properties WHERE id = $1 AND agency_id = $2`,
      [params.propertyId, params.agencyId]
    );
    if (!property.rows[0]) throw new Error("Cette annonce n'appartient pas à ce compte.");
    const paymentId = await insertGrantPayment(client, {
      userId: params.userId,
      agencyId: params.agencyId,
      propertyId: params.propertyId,
      offerCode: "admin_boost",
      adminId: params.adminId,
    });
    const days = Math.max(1, Math.ceil((params.endsAt.getTime() - Date.now()) / 86_400_000));
    await client.query(
      `INSERT INTO promotions (id, agency_id, property_id, payment_id, status, duration_days, ranking_weight, starts_at, ends_at)
       VALUES ($1, $2, $3, $4, 'active', $5, 1.2, NOW(), $6)`,
      [crypto.randomUUID(), params.agencyId, params.propertyId, paymentId, days, params.endsAt.toISOString()]
    );
    await client.query(`UPDATE properties SET is_sponsored = TRUE WHERE id = $1`, [params.propertyId]);
    return { title: String(property.rows[0].title) };
  });
}

export async function revokeBoost(agencyId: string, promotionId: string): Promise<{ title: string } | null> {
  return inTransaction(async (client) => {
    const res = await client.query<Row>(
      `UPDATE promotions pr SET status = 'cancelled'
       FROM properties p
       WHERE pr.id = $1 AND pr.agency_id = $2 AND pr.status = 'active' AND p.id = pr.property_id
       RETURNING p.title`,
      [promotionId, agencyId]
    );
    if (!res.rows[0]) return null;
    await refreshSponsoredFlags(client, agencyId);
    return { title: String(res.rows[0].title) };
  });
}

/* ------------------------------------------------------------------ */
/* Préférences e-mail                                                  */
/* ------------------------------------------------------------------ */

export async function setMarketingOptOut(userId: string, optOut: boolean): Promise<boolean> {
  const pool = await ensurePgReady();
  const res = await pool.query(`UPDATE users SET marketing_opt_out = $2 WHERE id = $1`, [userId, optOut]);
  return (res.rowCount ?? 0) > 0;
}
