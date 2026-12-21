import crypto from "crypto";
import { newsDb } from "@/lib/news/schema";

/** Accès aux données des actualités (sources, articles, journal de collecte, statistiques). */

export type NewsStatus = "pending" | "published" | "unpublished" | "rejected" | "discarded";

export type NewsSource = {
  id: string;
  name: string;
  kind: "rss" | "html";
  url: string;
  siteUrl: string;
  linkPattern: string;
  trusted: boolean;
  autoPublish: boolean;
  useImages: boolean;
  drcFocused: boolean;
  enabled: boolean;
  fetchIntervalMinutes: number;
  notes: string;
  lastFetchedAt: string | null;
  lastSuccessAt: string | null;
  lastError: string;
  consecutiveFailures: number;
  createdAt: string;
};

export type NewsArticle = {
  id: string;
  sourceId: string | null;
  sourceName: string;
  url: string;
  originalTitle: string;
  originalExcerpt: string;
  title: string;
  summary: string;
  summaryOrigin: "ai" | "source" | "admin";
  categorySlug: string | null;
  city: string | null;
  province: string | null;
  topics: string[];
  relevanceScore: number;
  relevanceReason: string;
  qualityWarnings: string[];
  imageUrl: string | null;
  publishedAt: string | null;
  collectedAt: string;
  status: NewsStatus;
  discardReason: string;
  autoPublished: boolean;
  slug: string;
  aiModel: string | null;
  aiError: string;
  wentLiveAt: string | null;
  useImages: boolean;
  /** Image copiée dans le stockage d'ActuHome (affichée seulement si la source l'autorise). */
  imageStored: boolean;
};

type Row = Record<string, unknown>;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : null);

function toSource(r: Row): NewsSource {
  return {
    id: String(r.id),
    name: String(r.name),
    kind: r.kind === "html" ? "html" : "rss",
    url: String(r.url),
    siteUrl: String(r.site_url ?? ""),
    linkPattern: String(r.link_pattern ?? ""),
    trusted: Boolean(r.trusted),
    autoPublish: Boolean(r.auto_publish),
    useImages: Boolean(r.use_images),
    drcFocused: r.drc_focused === undefined ? true : Boolean(r.drc_focused),
    enabled: Boolean(r.enabled),
    fetchIntervalMinutes: Number(r.fetch_interval_minutes),
    notes: String(r.notes ?? ""),
    lastFetchedAt: iso(r.last_fetched_at),
    lastSuccessAt: iso(r.last_success_at),
    lastError: String(r.last_error ?? ""),
    consecutiveFailures: Number(r.consecutive_failures ?? 0),
    createdAt: iso(r.created_at)!,
  };
}

function toArticle(r: Row): NewsArticle {
  return {
    id: String(r.id),
    sourceId: r.source_id ? String(r.source_id) : null,
    sourceName: String(r.source_name),
    url: String(r.url),
    originalTitle: String(r.original_title),
    originalExcerpt: String(r.original_excerpt ?? ""),
    title: String(r.title),
    summary: String(r.summary ?? ""),
    summaryOrigin: (r.summary_origin as NewsArticle["summaryOrigin"]) ?? "source",
    categorySlug: r.category_slug ? String(r.category_slug) : null,
    city: r.city ? String(r.city) : null,
    province: r.province ? String(r.province) : null,
    topics: (r.topics as string[]) ?? [],
    relevanceScore: Number(r.relevance_score ?? 0),
    relevanceReason: String(r.relevance_reason ?? ""),
    qualityWarnings: (r.quality_warnings as string[]) ?? [],
    imageUrl: r.image_url ? String(r.image_url) : null,
    publishedAt: iso(r.published_at),
    collectedAt: iso(r.collected_at)!,
    status: r.status as NewsStatus,
    discardReason: String(r.discard_reason ?? ""),
    autoPublished: Boolean(r.auto_published),
    slug: String(r.slug),
    aiModel: r.ai_model ? String(r.ai_model) : null,
    aiError: String(r.ai_error ?? ""),
    wentLiveAt: iso(r.went_live_at),
    // Image affichée seulement si la source l'autorise (réglage par source, désactivé par défaut).
    useImages: r.use_images === undefined ? false : Boolean(r.use_images),
    imageStored: Boolean(r.image_stored),
  };
}

/* ------------------------------------------------------------------ */
/* Sources                                                             */
/* ------------------------------------------------------------------ */

export async function listSources(): Promise<NewsSource[]> {
  const db = await newsDb();
  const res = await db.query("SELECT * FROM news_sources ORDER BY enabled DESC, name ASC");
  return res.rows.map(toSource);
}

export async function getSource(id: string): Promise<NewsSource | null> {
  const db = await newsDb();
  const res = await db.query("SELECT * FROM news_sources WHERE id = $1", [id]);
  return res.rows[0] ? toSource(res.rows[0]) : null;
}

export type SourceInput = {
  name: string;
  kind: "rss" | "html";
  url: string;
  siteUrl?: string;
  linkPattern?: string;
  trusted?: boolean;
  autoPublish?: boolean;
  useImages?: boolean;
  drcFocused?: boolean;
  enabled?: boolean;
  fetchIntervalMinutes?: number;
  notes?: string;
};

export async function createSource(input: SourceInput): Promise<NewsSource> {
  const db = await newsDb();
  const id = `${input.name.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "source"}-${crypto.randomBytes(2).toString("hex")}`;
  const res = await db.query(
    `INSERT INTO news_sources (id, name, kind, url, site_url, link_pattern, trusted, auto_publish, use_images, enabled, fetch_interval_minutes, notes, drc_focused)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING *`,
    [
      id,
      input.name,
      input.kind,
      input.url,
      input.siteUrl ?? "",
      input.linkPattern ?? "",
      input.trusted ?? false,
      input.autoPublish ?? false,
      input.useImages ?? true,
      input.enabled ?? true,
      input.fetchIntervalMinutes ?? 120,
      input.notes ?? "",
      input.drcFocused ?? true,
    ]
  );
  return toSource(res.rows[0]);
}

const SOURCE_COLUMNS: Record<keyof SourceInput, string> = {
  name: "name",
  kind: "kind",
  url: "url",
  siteUrl: "site_url",
  linkPattern: "link_pattern",
  trusted: "trusted",
  autoPublish: "auto_publish",
  useImages: "use_images",
  drcFocused: "drc_focused",
  enabled: "enabled",
  fetchIntervalMinutes: "fetch_interval_minutes",
  notes: "notes",
};

export async function updateSource(id: string, patch: Partial<SourceInput>): Promise<NewsSource | null> {
  const db = await newsDb();
  const sets: string[] = [];
  const values: unknown[] = [id];
  for (const [key, column] of Object.entries(SOURCE_COLUMNS)) {
    const value = patch[key as keyof SourceInput];
    if (value !== undefined) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }
  }
  if (patch.enabled === true) sets.push("consecutive_failures = 0");
  if (sets.length === 0) return getSource(id);
  const res = await db.query(`UPDATE news_sources SET ${sets.join(", ")}, updated_at = NOW() WHERE id = $1 RETURNING *`, values);
  return res.rows[0] ? toSource(res.rows[0]) : null;
}

/** Supprime la source ; ses articles déjà collectés restent (source_id mis à NULL). */
export async function deleteSource(id: string): Promise<boolean> {
  const db = await newsDb();
  const res = await db.query("DELETE FROM news_sources WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function dueSources(force: boolean, onlyId?: string): Promise<NewsSource[]> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT * FROM news_sources
     WHERE enabled AND ($1::text IS NULL OR id = $1)
       AND ($2 OR last_fetched_at IS NULL OR last_fetched_at < NOW() - make_interval(mins => fetch_interval_minutes))
     ORDER BY last_fetched_at ASC NULLS FIRST`,
    [onlyId ?? null, force]
  );
  return res.rows.map(toSource);
}

/** Après 10 échecs d'affilée, une source est mise en pause automatiquement (visible dans l'admin). */
export async function recordSourceResult(id: string, ok: boolean, error = ""): Promise<void> {
  const db = await newsDb();
  if (ok) {
    await db.query(
      `UPDATE news_sources SET last_fetched_at = NOW(), last_success_at = NOW(), last_error = '', consecutive_failures = 0 WHERE id = $1`,
      [id]
    );
  } else {
    await db.query(
      `UPDATE news_sources SET last_fetched_at = NOW(), last_error = $2, consecutive_failures = consecutive_failures + 1,
         enabled = CASE WHEN consecutive_failures + 1 >= 10 THEN FALSE ELSE enabled END
       WHERE id = $1`,
      [id, error.slice(0, 500)]
    );
  }
}

/* ------------------------------------------------------------------ */
/* Articles : collecte                                                 */
/* ------------------------------------------------------------------ */

export async function existingUrlHashes(hashes: string[]): Promise<Set<string>> {
  if (hashes.length === 0) return new Set();
  const db = await newsDb();
  const res = await db.query<{ url_hash: string }>("SELECT url_hash FROM news_articles WHERE url_hash = ANY($1)", [hashes]);
  return new Set(res.rows.map((r) => r.url_hash));
}

/** Titres retenus des 14 derniers jours (pour repérer un même sujet repris par plusieurs médias). */
export async function recentKeptTitles(): Promise<Array<{ id: string; title: string; originalTitle: string }>> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT id, title, original_title FROM news_articles
     WHERE status IN ('pending', 'published') AND collected_at > NOW() - INTERVAL '14 days'
     ORDER BY collected_at DESC LIMIT 500`
  );
  return res.rows.map((r) => ({ id: String(r.id), title: String(r.title), originalTitle: String(r.original_title) }));
}

export type NewArticle = {
  id: string;
  sourceId: string;
  sourceName: string;
  guid: string;
  url: string;
  urlHash: string;
  titleKey: string;
  originalTitle: string;
  originalExcerpt: string;
  title: string;
  summary: string;
  summaryOrigin: "ai" | "source";
  categorySlug: string | null;
  city: string | null;
  province: string | null;
  topics: string[];
  relevanceScore: number;
  relevanceReason: string;
  qualityWarnings: string[];
  imageUrl: string | null;
  publishedAt: string | null;
  status: NewsStatus;
  discardReason: string;
  duplicateOf: string | null;
  autoPublished: boolean;
  slug: string;
  aiModel: string | null;
  aiError: string;
};

/** Enregistre un article ; ignoré sans erreur s'il existe déjà (même adresse ou même identifiant). */
export async function insertArticle(a: NewArticle): Promise<boolean> {
  const db = await newsDb();
  const res = await db.query(
    `INSERT INTO news_articles (
       id, source_id, source_name, guid, url, url_hash, title_key, original_title, original_excerpt, title, summary,
       summary_origin, category_slug, city, province, topics, relevance_score, relevance_reason, quality_warnings,
       image_url, published_at, status, discard_reason, duplicate_of, auto_published, slug, ai_model, ai_error, went_live_at
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,
       CASE WHEN $22 = 'published' THEN NOW() ELSE NULL END)
     ON CONFLICT DO NOTHING`,
    [
      a.id, a.sourceId, a.sourceName, a.guid.slice(0, 500), a.url, a.urlHash, a.titleKey, a.originalTitle, a.originalExcerpt,
      a.title, a.summary, a.summaryOrigin, a.categorySlug, a.city, a.province, a.topics, a.relevanceScore, a.relevanceReason,
      a.qualityWarnings, a.imageUrl, a.publishedAt, a.status, a.discardReason, a.duplicateOf, a.autoPublished, a.slug, a.aiModel, a.aiError,
    ]
  );
  return (res.rowCount ?? 0) > 0;
}

/* ------------------------------------------------------------------ */
/* Articles : administration                                           */
/* ------------------------------------------------------------------ */

export async function listArticlesForAdmin(params: {
  status: NewsStatus | "all";
  q?: string;
  sourceId?: string;
  page?: number;
  pageSize?: number;
}): Promise<{ items: NewsArticle[]; total: number }> {
  const db = await newsDb();
  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 25));
  const offset = Math.max(0, (params.page ?? 1) - 1) * pageSize;
  const q = params.q?.trim() ? `%${params.q.trim()}%` : null;
  const where = `($1 = 'all' OR a.status = $1) AND ($2::text IS NULL OR a.title ILIKE $2 OR a.original_title ILIKE $2 OR a.summary ILIKE $2)
                 AND ($3::text IS NULL OR a.source_id = $3)`;
  const args = [params.status, q, params.sourceId ?? null];
  const [rows, count] = [
    await db.query(
      `SELECT a.*, s.use_images FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id
       WHERE ${where} ORDER BY a.collected_at DESC LIMIT ${pageSize} OFFSET ${offset}`,
      args
    ),
    await db.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM news_articles a WHERE ${where}`, args),
  ];
  return { items: rows.rows.map(toArticle), total: Number(count.rows[0]?.n ?? 0) };
}

export async function getArticle(id: string): Promise<NewsArticle | null> {
  const db = await newsDb();
  const res = await db.query(
    "SELECT a.*, s.use_images FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id WHERE a.id = $1",
    [id]
  );
  return res.rows[0] ? toArticle(res.rows[0]) : null;
}

export type ArticlePatch = {
  title?: string;
  summary?: string;
  categorySlug?: string | null;
  city?: string | null;
  province?: string | null;
  status?: NewsStatus;
};

export async function updateArticle(id: string, patch: ArticlePatch, adminId: string): Promise<NewsArticle | null> {
  const db = await newsDb();
  const sets: string[] = ["reviewed_by = $2", "reviewed_at = NOW()", "updated_at = NOW()"];
  const values: unknown[] = [id, adminId];
  const add = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };
  if (patch.title !== undefined) add("title", patch.title);
  if (patch.summary !== undefined) {
    add("summary", patch.summary);
    sets.push("summary_origin = 'admin'");
  }
  if (patch.categorySlug !== undefined) add("category_slug", patch.categorySlug);
  if (patch.city !== undefined) add("city", patch.city);
  if (patch.province !== undefined) add("province", patch.province);
  if (patch.status !== undefined) {
    add("status", patch.status);
    if (patch.status === "published") sets.push("went_live_at = COALESCE(went_live_at, NOW())");
  }
  const res = await db.query(`UPDATE news_articles SET ${sets.join(", ")} WHERE id = $1 RETURNING id`, values);
  return res.rows[0] ? getArticle(id) : null;
}

/* ------------------------------------------------------------------ */
/* Articles : site public                                              */
/* ------------------------------------------------------------------ */

export async function listPublishedArticles(params: {
  category?: string | null;
  q?: string | null;
  page?: number;
  pageSize?: number;
}): Promise<{ items: NewsArticle[]; total: number }> {
  const db = await newsDb();
  const pageSize = Math.min(48, Math.max(3, params.pageSize ?? 12));
  const offset = Math.max(0, (params.page ?? 1) - 1) * pageSize;
  const q = params.q?.trim() ? `%${params.q.trim().slice(0, 100)}%` : null;
  const where = `a.status = 'published' AND ($1::text IS NULL OR a.category_slug = $1)
                 AND ($2::text IS NULL OR a.title ILIKE $2 OR a.summary ILIKE $2 OR a.city ILIKE $2 OR a.province ILIKE $2)`;
  const args = [params.category ?? null, q];
  const rows = await db.query(
    `SELECT a.*, s.use_images FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id
     WHERE ${where} ORDER BY COALESCE(a.published_at, a.went_live_at) DESC LIMIT ${pageSize} OFFSET ${offset}`,
    args
  );
  const count = await db.query<{ n: string }>(`SELECT COUNT(*)::text AS n FROM news_articles a WHERE ${where}`, args);
  return { items: rows.rows.map(toArticle), total: Number(count.rows[0]?.n ?? 0) };
}

export async function getPublishedArticleBySlug(slug: string): Promise<NewsArticle | null> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT a.*, s.use_images FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id
     WHERE a.slug = $1 AND a.status = 'published'`,
    [slug]
  );
  return res.rows[0] ? toArticle(res.rows[0]) : null;
}

export async function relatedArticles(article: NewsArticle, limit = 3): Promise<NewsArticle[]> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT a.*, s.use_images FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id
     WHERE a.status = 'published' AND a.id <> $1 AND (a.category_slug = $2 OR $2::text IS NULL)
     ORDER BY COALESCE(a.published_at, a.went_live_at) DESC LIMIT $3`,
    [article.id, article.categorySlug, limit]
  );
  return res.rows.map(toArticle);
}

/** Pour le sitemap : articles publiés dont le résumé est propre à ActuHome (IA ou rédaction). */
export async function indexableArticles(): Promise<Array<{ slug: string; updatedAt: string }>> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT slug, updated_at FROM news_articles WHERE status = 'published' AND summary_origin <> 'source'
     ORDER BY went_live_at DESC LIMIT 5000`
  );
  return res.rows.map((r) => ({ slug: String(r.slug), updatedAt: iso(r.updated_at)! }));
}

/* ------------------------------------------------------------------ */
/* Journal, verrou, statistiques                                       */
/* ------------------------------------------------------------------ */

export type FetchLog = {
  id: string;
  runId: string;
  sourceId: string | null;
  sourceName: string;
  trigger: string;
  status: "success" | "partial" | "error" | "skipped";
  itemsFound: number;
  itemsNew: number;
  itemsDuplicate: number;
  itemsDiscarded: number;
  itemsPending: number;
  itemsPublished: number;
  aiCalls: number;
  message: string;
  startedAt: string;
  durationMs: number;
};

export async function insertFetchLog(log: Omit<FetchLog, "id" | "startedAt"> & { startedAt: Date }): Promise<void> {
  const db = await newsDb();
  await db.query(
    `INSERT INTO news_fetch_logs (id, run_id, source_id, source_name, trigger, status, items_found, items_new, items_duplicate,
       items_discarded, items_pending, items_published, ai_calls, message, started_at, duration_ms)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
    [
      crypto.randomUUID(), log.runId, log.sourceId, log.sourceName, log.trigger, log.status, log.itemsFound, log.itemsNew,
      log.itemsDuplicate, log.itemsDiscarded, log.itemsPending, log.itemsPublished, log.aiCalls, log.message.slice(0, 1000),
      log.startedAt, log.durationMs,
    ]
  );
  // Journal limité aux 90 derniers jours.
  await db.query("DELETE FROM news_fetch_logs WHERE started_at < NOW() - INTERVAL '90 days'");
}

export async function listFetchLogs(limit = 100, onlyErrors = false): Promise<FetchLog[]> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT * FROM news_fetch_logs WHERE ($1 = FALSE OR status IN ('error', 'partial')) ORDER BY started_at DESC LIMIT $2`,
    [onlyErrors, Math.min(500, limit)]
  );
  return res.rows.map((r) => ({
    id: String(r.id),
    runId: String(r.run_id),
    sourceId: r.source_id ? String(r.source_id) : null,
    sourceName: String(r.source_name),
    trigger: String(r.trigger),
    status: r.status as FetchLog["status"],
    itemsFound: Number(r.items_found),
    itemsNew: Number(r.items_new),
    itemsDuplicate: Number(r.items_duplicate),
    itemsDiscarded: Number(r.items_discarded),
    itemsPending: Number(r.items_pending),
    itemsPublished: Number(r.items_published),
    aiCalls: Number(r.ai_calls),
    message: String(r.message),
    startedAt: iso(r.started_at)!,
    durationMs: Number(r.duration_ms),
  }));
}

/** Verrou de collecte (une seule collecte à la fois), libéré automatiquement après 15 minutes. */
export async function acquireCollectionLock(owner: string): Promise<boolean> {
  const db = await newsDb();
  const res = await db.query(
    `INSERT INTO app_meta (key, value, updated_at) VALUES ('news_collection_lock', $1, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()
       WHERE app_meta.updated_at < NOW() - INTERVAL '15 minutes' OR app_meta.value = ''
     RETURNING key`,
    [owner]
  );
  return (res.rowCount ?? 0) > 0;
}

export async function releaseCollectionLock(owner: string): Promise<void> {
  const db = await newsDb();
  await db.query("UPDATE app_meta SET value = '', updated_at = NOW() WHERE key = 'news_collection_lock' AND value = $1", [owner]);
}

/** Date de la dernière collecte terminée (pour le déclenchement « au passage » des visiteurs). */
export async function lastCollectionAt(): Promise<Date | null> {
  const db = await newsDb();
  const res = await db.query<{ t: string | null }>("SELECT MAX(started_at)::text AS t FROM news_fetch_logs");
  return res.rows[0]?.t ? new Date(res.rows[0].t) : null;
}

export type NewsStats = {
  byStatus: Record<NewsStatus, number>;
  publishedLast7Days: number;
  publishedLast30Days: number;
  autoPublishedLast30Days: number;
  collectedLast7Days: number;
  byCategory: Array<{ slug: string | null; count: number }>;
  bySource: Array<{ name: string; collected: number; published: number }>;
  runsLast24h: number;
  errorsLast24h: number;
  aiCallsLast30Days: number;
  lastRunAt: string | null;
};

export async function getNewsStats(): Promise<NewsStats> {
  const db = await newsDb();
  const status = await db.query<{ status: NewsStatus; n: string }>("SELECT status, COUNT(*)::text AS n FROM news_articles GROUP BY status");
  const byStatus = { pending: 0, published: 0, unpublished: 0, rejected: 0, discarded: 0 } as Record<NewsStatus, number>;
  for (const r of status.rows) byStatus[r.status] = Number(r.n);
  const counts = await db.query<Record<string, string>>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'published' AND went_live_at > NOW() - INTERVAL '7 days')::text AS p7,
       COUNT(*) FILTER (WHERE status = 'published' AND went_live_at > NOW() - INTERVAL '30 days')::text AS p30,
       COUNT(*) FILTER (WHERE auto_published AND went_live_at > NOW() - INTERVAL '30 days')::text AS auto30,
       COUNT(*) FILTER (WHERE collected_at > NOW() - INTERVAL '7 days')::text AS c7
     FROM news_articles`
  );
  const cat = await db.query<{ slug: string | null; n: string }>(
    "SELECT category_slug AS slug, COUNT(*)::text AS n FROM news_articles WHERE status = 'published' GROUP BY category_slug ORDER BY COUNT(*) DESC"
  );
  const src = await db.query<{ name: string; collected: string; published: string }>(
    `SELECT source_name AS name, COUNT(*)::text AS collected, COUNT(*) FILTER (WHERE status = 'published')::text AS published
     FROM news_articles WHERE collected_at > NOW() - INTERVAL '30 days' GROUP BY source_name ORDER BY COUNT(*) DESC`
  );
  const runs = await db.query<Record<string, string | null>>(
    `SELECT COUNT(DISTINCT run_id)::text AS runs,
            COUNT(*) FILTER (WHERE status IN ('error', 'partial'))::text AS errors,
            (SELECT COALESCE(SUM(ai_calls), 0)::text FROM news_fetch_logs WHERE started_at > NOW() - INTERVAL '30 days') AS ai,
            (SELECT MAX(started_at)::text FROM news_fetch_logs) AS last
     FROM news_fetch_logs WHERE started_at > NOW() - INTERVAL '24 hours'`
  );
  const c = counts.rows[0] ?? {};
  const r = runs.rows[0] ?? {};
  return {
    byStatus,
    publishedLast7Days: Number(c.p7 ?? 0),
    publishedLast30Days: Number(c.p30 ?? 0),
    autoPublishedLast30Days: Number(c.auto30 ?? 0),
    collectedLast7Days: Number(c.c7 ?? 0),
    byCategory: cat.rows.map((x) => ({ slug: x.slug, count: Number(x.n) })),
    bySource: src.rows.map((x) => ({ name: x.name, collected: Number(x.collected), published: Number(x.published) })),
    runsLast24h: Number(r.runs ?? 0),
    errorsLast24h: Number(r.errors ?? 0),
    aiCallsLast30Days: Number(r.ai ?? 0),
    lastRunAt: r.last ? new Date(r.last).toISOString() : null,
  };
}

/* ------------------------------------------------------------------ */
/* Réglages généraux, analyse différée, images                         */
/* ------------------------------------------------------------------ */

export type NewsSettings = {
  /** L'IA publie elle-même, sans validation humaine, les articles qui respectent toutes les règles strictes. */
  aiAutoValidate: boolean;
};

const DEFAULT_SETTINGS: NewsSettings = { aiAutoValidate: false };

export async function getNewsSettings(): Promise<NewsSettings> {
  const db = await newsDb();
  const res = await db.query<{ value: string }>("SELECT value FROM app_meta WHERE key = 'news_settings'");
  try {
    return { ...DEFAULT_SETTINGS, ...(res.rows[0] ? (JSON.parse(res.rows[0].value) as Partial<NewsSettings>) : {}) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveNewsSettings(patch: Partial<NewsSettings>): Promise<NewsSettings> {
  const next = { ...(await getNewsSettings()), ...patch };
  const db = await newsDb();
  await db.query(
    `INSERT INTO app_meta (key, value, updated_at) VALUES ('news_settings', $1, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [JSON.stringify(next)]
  );
  return next;
}

export type BacklogArticle = NewsArticle & { source: Pick<NewsSource, "trusted" | "autoPublish" | "drcFocused" | "useImages"> | null };

/** Articles à valider qui n'ont jamais été analysés par l'IA (collectés avant son activation, ou quota atteint). */
export async function listUnanalyzedPending(limit: number): Promise<BacklogArticle[]> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT a.*, s.use_images, s.trusted AS s_trusted, s.auto_publish AS s_auto, s.drc_focused AS s_drc
     FROM news_articles a LEFT JOIN news_sources s ON s.id = a.source_id
     WHERE a.status = 'pending' AND a.ai_model IS NULL AND a.summary_origin = 'source'
     ORDER BY a.collected_at DESC LIMIT $1`,
    [limit]
  );
  return res.rows.map((r) => ({
    ...toArticle(r),
    source: r.s_trusted === null || r.s_trusted === undefined
      ? null
      : { trusted: Boolean(r.s_trusted), autoPublish: Boolean(r.s_auto), drcFocused: Boolean(r.s_drc), useImages: Boolean(r.use_images) },
  }));
}

export async function applyAnalysisResult(
  id: string,
  fields: {
    status: NewsStatus;
    title: string;
    summary: string;
    summaryOrigin: "ai" | "source";
    categorySlug: string | null;
    city: string | null;
    province: string | null;
    topics: string[];
    relevanceScore: number;
    relevanceReason: string;
    qualityWarnings: string[];
    discardReason: string;
    autoPublished: boolean;
    aiModel: string | null;
    aiError: string;
  }
): Promise<void> {
  const db = await newsDb();
  await db.query(
    `UPDATE news_articles SET status = $2, title = $3, summary = $4, summary_origin = $5, category_slug = $6, city = $7,
       province = $8, topics = $9, relevance_score = $10, relevance_reason = $11, quality_warnings = $12, discard_reason = $13,
       auto_published = $14, ai_model = $15, ai_error = $16, updated_at = NOW(),
       went_live_at = CASE WHEN $2 = 'published' THEN COALESCE(went_live_at, NOW()) ELSE went_live_at END
     WHERE id = $1 AND status = 'pending'`,
    [
      id, fields.status, fields.title, fields.summary, fields.summaryOrigin, fields.categorySlug, fields.city, fields.province,
      fields.topics, fields.relevanceScore, fields.relevanceReason, fields.qualityWarnings, fields.discardReason,
      fields.autoPublished, fields.aiModel, fields.aiError,
    ]
  );
}

/**
 * Articles d'une source qui autorise ses images, dont la photo n'a pas encore été copiée : soit l'adresse de
 * l'image est connue, soit il faut la chercher sur la page de l'article (une seule tentative par article).
 * Les articles publiés passent en premier.
 */
export async function listArticlesNeedingImage(limit: number): Promise<Array<{ id: string; imageUrl: string | null; pageUrl: string }>> {
  const db = await newsDb();
  const res = await db.query(
    `SELECT a.id, a.image_url, a.url FROM news_articles a JOIN news_sources s ON s.id = a.source_id
     WHERE s.use_images AND NOT a.image_stored AND NOT a.image_checked AND a.status IN ('pending', 'published')
     ORDER BY (a.status = 'published') DESC, a.collected_at DESC LIMIT $1`,
    [limit]
  );
  return res.rows.map((r) => ({ id: String(r.id), imageUrl: r.image_url ? String(r.image_url) : null, pageUrl: String(r.url) }));
}

/** Aucune photo exploitable trouvée : l'article n'est plus retenté. */
export async function markImageChecked(id: string, foundUrl?: string | null): Promise<void> {
  const db = await newsDb();
  await db.query(
    "UPDATE news_articles SET image_checked = TRUE, image_url = COALESCE(image_url, $2), updated_at = NOW() WHERE id = $1",
    [id, foundUrl ?? null]
  );
}

export async function setStoredImage(id: string, storedUrl: string): Promise<void> {
  const db = await newsDb();
  await db.query(
    `UPDATE news_articles SET source_image_url = COALESCE(source_image_url, image_url), image_url = $2, image_stored = TRUE,
       image_checked = TRUE, updated_at = NOW() WHERE id = $1`,
    [id, storedUrl]
  );
}
