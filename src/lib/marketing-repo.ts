import crypto from "crypto";
import { ensurePgReady } from "@/lib/postgres-db";
import { getOwnerAdminEmail } from "@/lib/owner-admin";

type Row = Record<string, unknown>;

export const MARKETING_AUDIENCES = {
  all: "Tous les utilisateurs",
  clients: "Clients (acheteurs et locataires)",
  sellers: "Vendeurs et agences",
  sellers_without_badge: "Vendeurs sans Badge Bleu",
  verified: "Comptes avec Badge Bleu",
  inactive_30d: "Inactifs depuis 30 jours",
  new_30d: "Inscrits ces 30 derniers jours",
} as const;
export type MarketingAudience = keyof typeof MARKETING_AUDIENCES;

export const MARKETING_KINDS = {
  news: "Nouveauté",
  promo: "Promotion",
  info: "Information",
} as const;
export type MarketingKind = keyof typeof MARKETING_KINDS;

export type CampaignStatus = "draft" | "sending" | "sent" | "cancelled";

export interface CampaignInput {
  name: string;
  subject: string;
  preheader: string;
  kind: MarketingKind;
  headline: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  promoCode: string;
  promoDetail: string;
  audience: MarketingAudience;
}

export interface MarketingCampaign extends CampaignInput {
  id: string;
  status: CampaignStatus;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  pendingCount: number;
  createdAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

const iso = (value: unknown): string | null => (value ? new Date(value as string).toISOString() : null);

function audienceWhere(audience: MarketingAudience): string {
  // Toujours : compte actif, non désabonné, adresse plausible, hors administrateur.
  const base = `u.marketing_opt_out = FALSE
    AND (u.suspended_until IS NULL OR u.suspended_until <= NOW())
    AND u.email LIKE '%@%.%' AND u.email NOT LIKE '%.local'
    AND lower(u.email) <> $1`;
  const verified = `EXISTS (SELECT 1 FROM agencies a WHERE a.owner_id = u.id AND a.is_verified = TRUE)`;
  switch (audience) {
    case "clients":
      return `${base} AND u.role = 'client'`;
    case "sellers":
      return `${base} AND u.role IN ('seller', 'agency')`;
    case "sellers_without_badge":
      return `${base} AND u.role IN ('seller', 'agency') AND NOT ${verified}`;
    case "verified":
      return `${base} AND ${verified}`;
    case "inactive_30d":
      return `${base} AND (u.last_login_at IS NULL OR u.last_login_at < NOW() - INTERVAL '30 days')`;
    case "new_30d":
      return `${base} AND u.created_at >= NOW() - INTERVAL '30 days'`;
    default:
      return base;
  }
}

export async function countAudiences(): Promise<Record<MarketingAudience, number>> {
  const pool = await ensurePgReady();
  const owner = getOwnerAdminEmail();
  const entries = await Promise.all(
    (Object.keys(MARKETING_AUDIENCES) as MarketingAudience[]).map(async (audience) => {
      const res = await pool.query<{ n: number }>(
        `SELECT COUNT(*)::int AS n FROM users u WHERE ${audienceWhere(audience)}`,
        [owner]
      );
      return [audience, Number(res.rows[0]?.n ?? 0)] as const;
    })
  );
  return Object.fromEntries(entries) as Record<MarketingAudience, number>;
}

function mapCampaign(r: Row): MarketingCampaign {
  return {
    id: String(r.id),
    name: String(r.name),
    subject: String(r.subject),
    preheader: String(r.preheader || ""),
    kind: (String(r.kind) in MARKETING_KINDS ? r.kind : "news") as MarketingKind,
    headline: String(r.headline),
    body: String(r.body),
    imageUrl: String(r.image_url || ""),
    ctaLabel: String(r.cta_label || ""),
    ctaUrl: String(r.cta_url || ""),
    promoCode: String(r.promo_code || ""),
    promoDetail: String(r.promo_detail || ""),
    audience: (String(r.audience) in MARKETING_AUDIENCES ? r.audience : "all") as MarketingAudience,
    status: String(r.status) as CampaignStatus,
    totalRecipients: Number(r.total_recipients ?? 0),
    sentCount: Number(r.sent_count ?? 0),
    failedCount: Number(r.failed_count ?? 0),
    pendingCount: Number(r.pending_count ?? 0),
    createdAt: iso(r.created_at),
    startedAt: iso(r.started_at),
    completedAt: iso(r.completed_at),
  };
}

const CAMPAIGN_SELECT = `SELECT c.*,
  (SELECT COUNT(*) FROM marketing_recipients r
    WHERE r.campaign_id = c.id AND r.status IN ('pending', 'processing'))::int AS pending_count
  FROM marketing_campaigns c`;

export async function listCampaigns(): Promise<MarketingCampaign[]> {
  const pool = await ensurePgReady();
  const res = await pool.query<Row>(`${CAMPAIGN_SELECT} ORDER BY c.created_at DESC LIMIT 100`);
  return res.rows.map(mapCampaign);
}

export async function getCampaign(id: string): Promise<MarketingCampaign | null> {
  const pool = await ensurePgReady();
  const res = await pool.query<Row>(`${CAMPAIGN_SELECT} WHERE c.id = $1`, [id]);
  return res.rows[0] ? mapCampaign(res.rows[0]) : null;
}

export async function saveCampaign(input: CampaignInput, adminId: string, id?: string): Promise<MarketingCampaign> {
  const pool = await ensurePgReady();
  const values = [
    input.name,
    input.subject,
    input.preheader,
    input.kind,
    input.headline,
    input.body,
    input.imageUrl,
    input.ctaLabel,
    input.ctaUrl,
    input.promoCode,
    input.promoDetail,
    input.audience,
  ];
  if (id) {
    const res = await pool.query(
      `UPDATE marketing_campaigns SET name = $2, subject = $3, preheader = $4, kind = $5, headline = $6,
         body = $7, image_url = $8, cta_label = $9, cta_url = $10, promo_code = $11, promo_detail = $12,
         audience = $13, updated_at = NOW()
       WHERE id = $1 AND status = 'draft'`,
      [id, ...values]
    );
    if (!res.rowCount) throw new Error("Seul un brouillon peut être modifié.");
  } else {
    id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO marketing_campaigns (id, name, subject, preheader, kind, headline, body, image_url,
         cta_label, cta_url, promo_code, promo_detail, audience, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
      [id, ...values, adminId]
    );
  }
  return (await getCampaign(id))!;
}

export async function deleteDraftCampaign(id: string): Promise<boolean> {
  const pool = await ensurePgReady();
  const res = await pool.query(`DELETE FROM marketing_campaigns WHERE id = $1 AND status = 'draft'`, [id]);
  return (res.rowCount ?? 0) > 0;
}

/** Fige la liste des destinataires et passe la campagne en cours d'envoi. */
export async function launchCampaign(id: string): Promise<number> {
  const pool = await ensurePgReady();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const campaign = await client.query<Row>(
      `SELECT audience, status FROM marketing_campaigns WHERE id = $1 FOR UPDATE`,
      [id]
    );
    const row = campaign.rows[0];
    if (!row || row.status !== "draft") throw new Error("Cette campagne a déjà été lancée.");
    const audience = (String(row.audience) in MARKETING_AUDIENCES ? row.audience : "all") as MarketingAudience;
    const inserted = await client.query(
      `INSERT INTO marketing_recipients (campaign_id, user_id, email, full_name)
       SELECT $2, u.id, u.email, u.full_name FROM users u WHERE ${audienceWhere(audience)}
       ON CONFLICT DO NOTHING`,
      [getOwnerAdminEmail(), id]
    );
    const total = inserted.rowCount ?? 0;
    await client.query(
      `UPDATE marketing_campaigns SET status = $2, total_recipients = $3, started_at = NOW(),
         completed_at = CASE WHEN $3 = 0 THEN NOW() ELSE NULL END, updated_at = NOW()
       WHERE id = $1`,
      [id, total === 0 ? "sent" : "sending", total]
    );
    await client.query("COMMIT");
    return total;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** Réserve le prochain lot de destinataires (un lot bloqué plus de 5 min est repris). */
export async function claimRecipients(
  campaignId: string,
  limit: number
): Promise<Array<{ userId: string; email: string; fullName: string }>> {
  const pool = await ensurePgReady();
  const res = await pool.query<Row>(
    `UPDATE marketing_recipients r SET status = 'processing', claimed_at = NOW(), attempts = attempts + 1
     WHERE (r.campaign_id, r.user_id) IN (
       SELECT campaign_id, user_id FROM marketing_recipients
       WHERE campaign_id = $1 AND (status = 'pending'
         OR (status = 'processing' AND claimed_at < NOW() - INTERVAL '5 minutes'))
       ORDER BY email LIMIT $2
       FOR UPDATE SKIP LOCKED
     )
     AND EXISTS (SELECT 1 FROM marketing_campaigns c WHERE c.id = $1 AND c.status = 'sending')
     RETURNING r.user_id, r.email, r.full_name`,
    [campaignId, Math.min(50, Math.max(1, limit))]
  );
  return res.rows.map((r) => ({
    userId: String(r.user_id),
    email: String(r.email),
    fullName: String(r.full_name || ""),
  }));
}

export async function markRecipient(
  campaignId: string,
  userId: string,
  result: { ok: true } | { ok: false; error: string }
): Promise<void> {
  const pool = await ensurePgReady();
  await pool.query(
    `UPDATE marketing_recipients SET status = $3, error = $4, sent_at = CASE WHEN $3 = 'sent' THEN NOW() ELSE sent_at END
     WHERE campaign_id = $1 AND user_id = $2`,
    [campaignId, userId, result.ok ? "sent" : "failed", result.ok ? "" : result.error.slice(0, 300)]
  );
}

/** Recalcule les compteurs et clôture la campagne quand il ne reste plus rien à envoyer. */
export async function refreshCampaignProgress(campaignId: string): Promise<MarketingCampaign | null> {
  const pool = await ensurePgReady();
  await pool.query(
    `UPDATE marketing_campaigns c SET
       sent_count = (SELECT COUNT(*) FROM marketing_recipients r WHERE r.campaign_id = c.id AND r.status = 'sent'),
       failed_count = (SELECT COUNT(*) FROM marketing_recipients r WHERE r.campaign_id = c.id AND r.status = 'failed'),
       updated_at = NOW()
     WHERE c.id = $1`,
    [campaignId]
  );
  await pool.query(
    `UPDATE marketing_campaigns c SET status = 'sent', completed_at = NOW()
     WHERE c.id = $1 AND c.status = 'sending' AND NOT EXISTS (
       SELECT 1 FROM marketing_recipients r WHERE r.campaign_id = c.id AND r.status IN ('pending', 'processing')
     )`,
    [campaignId]
  );
  return getCampaign(campaignId);
}

export async function retryFailedRecipients(campaignId: string): Promise<number> {
  const pool = await ensurePgReady();
  const res = await pool.query(
    `UPDATE marketing_recipients SET status = 'pending', error = ''
     WHERE campaign_id = $1 AND status = 'failed'`,
    [campaignId]
  );
  if (res.rowCount) {
    await pool.query(
      `UPDATE marketing_campaigns SET status = 'sending', completed_at = NULL, updated_at = NOW()
       WHERE id = $1 AND status IN ('sent', 'sending')`,
      [campaignId]
    );
  }
  return res.rowCount ?? 0;
}

/** Après une limite d’envoi : remet en attente ce qui n’a pas pu partir à cause de la limite. */
export async function releaseQuotaBlocked(campaignId: string): Promise<void> {
  const pool = await ensurePgReady();
  await pool.query(
    `UPDATE marketing_recipients SET status = 'pending', error = ''
     WHERE campaign_id = $1 AND (status = 'processing' OR (status = 'failed' AND error LIKE 'Limite%'))`,
    [campaignId]
  );
}

export async function cancelCampaign(campaignId: string): Promise<void> {
  const pool = await ensurePgReady();
  await pool.query(
    `UPDATE marketing_recipients SET status = 'skipped' WHERE campaign_id = $1 AND status IN ('pending', 'processing')`,
    [campaignId]
  );
  await pool.query(
    `UPDATE marketing_campaigns SET status = 'cancelled', completed_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND status IN ('sending', 'draft')`,
    [campaignId]
  );
}

/** E-mails marketing envoyés depuis minuit (heure de Kinshasa) : pour respecter le quota Gmail. */
export async function countMarketingEmailsSentToday(): Promise<number> {
  const pool = await ensurePgReady();
  const res = await pool.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM marketing_recipients
     WHERE status = 'sent'
       AND sent_at >= (date_trunc('day', NOW() AT TIME ZONE 'Africa/Kinshasa') AT TIME ZONE 'Africa/Kinshasa')`
  );
  return Number(res.rows[0]?.n ?? 0);
}
