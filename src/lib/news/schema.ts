import type { Pool } from "pg";
import { ensurePgReady } from "@/lib/postgres-db";
import { NEWS_CATEGORIES } from "@/lib/news/taxonomy";

/**
 * Migrations des actualités, versionnées et rejouables : chaque version ne s'exécute qu'une fois
 * (numéro enregistré dans app_meta.news_schema_version). Elles n'ajoutent que de nouvelles tables :
 * aucune table existante d'ActuHome n'est modifiée.
 */

const MIGRATIONS: Array<{ version: number; sql: string }> = [
  {
    version: 1,
    sql: `
      CREATE TABLE IF NOT EXISTS news_categories (
        slug TEXT PRIMARY KEY,
        label TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS news_sources (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('rss', 'html')),
        url TEXT NOT NULL UNIQUE,
        site_url TEXT NOT NULL DEFAULT '',
        -- Méthode « html » : motif (expression régulière) des liens d'articles sur la page de liste.
        link_pattern TEXT NOT NULL DEFAULT '',
        trusted BOOLEAN NOT NULL DEFAULT FALSE,
        auto_publish BOOLEAN NOT NULL DEFAULT FALSE,
        use_images BOOLEAN NOT NULL DEFAULT FALSE,
        -- Média consacré à la RDC (sinon : seuls les articles qui citent la RDC sont gardés).
        drc_focused BOOLEAN NOT NULL DEFAULT TRUE,
        enabled BOOLEAN NOT NULL DEFAULT TRUE,
        fetch_interval_minutes INTEGER NOT NULL DEFAULT 120 CHECK (fetch_interval_minutes BETWEEN 30 AND 10080),
        notes TEXT NOT NULL DEFAULT '',
        last_fetched_at TIMESTAMPTZ,
        last_success_at TIMESTAMPTZ,
        last_error TEXT NOT NULL DEFAULT '',
        consecutive_failures INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS news_articles (
        id TEXT PRIMARY KEY,
        source_id TEXT REFERENCES news_sources(id) ON DELETE SET NULL,
        source_name TEXT NOT NULL,
        guid TEXT NOT NULL,
        url TEXT NOT NULL,
        url_hash TEXT NOT NULL UNIQUE,
        title_key TEXT NOT NULL DEFAULT '',
        original_title TEXT NOT NULL,
        original_excerpt TEXT NOT NULL DEFAULT '',
        title TEXT NOT NULL,
        summary TEXT NOT NULL DEFAULT '',
        summary_origin TEXT NOT NULL DEFAULT 'source' CHECK (summary_origin IN ('ai', 'source', 'admin')),
        category_slug TEXT REFERENCES news_categories(slug) ON DELETE SET NULL,
        city TEXT,
        province TEXT,
        topics TEXT[] NOT NULL DEFAULT '{}',
        relevance_score REAL NOT NULL DEFAULT 0,
        relevance_reason TEXT NOT NULL DEFAULT '',
        quality_warnings TEXT[] NOT NULL DEFAULT '{}',
        image_url TEXT,
        published_at TIMESTAMPTZ,
        collected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        status TEXT NOT NULL DEFAULT 'pending'
          CHECK (status IN ('pending', 'published', 'unpublished', 'rejected', 'discarded')),
        discard_reason TEXT NOT NULL DEFAULT '',
        duplicate_of TEXT,
        auto_published BOOLEAN NOT NULL DEFAULT FALSE,
        slug TEXT NOT NULL UNIQUE,
        ai_model TEXT,
        ai_error TEXT NOT NULL DEFAULT '',
        reviewed_by TEXT,
        reviewed_at TIMESTAMPTZ,
        went_live_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (source_id, guid)
      );
      CREATE INDEX IF NOT EXISTS idx_news_articles_live ON news_articles (status, went_live_at DESC);
      CREATE INDEX IF NOT EXISTS idx_news_articles_category ON news_articles (category_slug, status, went_live_at DESC);
      CREATE INDEX IF NOT EXISTS idx_news_articles_collected ON news_articles (collected_at DESC);
      CREATE INDEX IF NOT EXISTS idx_news_articles_title_key ON news_articles (title_key);

      CREATE TABLE IF NOT EXISTS news_fetch_logs (
        id TEXT PRIMARY KEY,
        run_id TEXT NOT NULL,
        source_id TEXT REFERENCES news_sources(id) ON DELETE SET NULL,
        source_name TEXT NOT NULL DEFAULT '',
        trigger TEXT NOT NULL DEFAULT 'cron',
        status TEXT NOT NULL CHECK (status IN ('success', 'partial', 'error', 'skipped')),
        items_found INTEGER NOT NULL DEFAULT 0,
        items_new INTEGER NOT NULL DEFAULT 0,
        items_duplicate INTEGER NOT NULL DEFAULT 0,
        items_discarded INTEGER NOT NULL DEFAULT 0,
        items_pending INTEGER NOT NULL DEFAULT 0,
        items_published INTEGER NOT NULL DEFAULT 0,
        ai_calls INTEGER NOT NULL DEFAULT 0,
        message TEXT NOT NULL DEFAULT '',
        started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        duration_ms INTEGER NOT NULL DEFAULT 0
      );
      CREATE INDEX IF NOT EXISTS idx_news_fetch_logs_started ON news_fetch_logs (started_at DESC);
    `,
  },
  {
    // v2 : images copiées dans le stockage d'ActuHome.
    version: 2,
    sql: `
      ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS source_image_url TEXT;
      ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS image_stored BOOLEAN NOT NULL DEFAULT FALSE;
      CREATE INDEX IF NOT EXISTS idx_news_articles_ai_backlog ON news_articles (collected_at DESC)
        WHERE status = 'pending' AND ai_model IS NULL;
    `,
  },
  {
    // v3 : photo de l'article d'origine affichée pour toutes les sources (décision du propriétaire, 16/12/2026).
    version: 3,
    sql: `
      ALTER TABLE news_sources ALTER COLUMN use_images SET DEFAULT TRUE;
      UPDATE news_sources SET use_images = TRUE;
      ALTER TABLE news_articles ADD COLUMN IF NOT EXISTS image_checked BOOLEAN NOT NULL DEFAULT FALSE;
    `,
  },
  {
    // v4 : ajout de nouvelles sources RSS vérifiées (DeskEco).
    version: 4,
    sql: `SELECT 1;`,
  },
  {
    // v5 : ajout de sources RSS vérifiées supplémentaires (médias RDC, économie et Primature).
    version: 5,
    sql: `SELECT 1;`,
  },
  {
    // v6 : ajout de 7 sources RSS vérifiées (Sénat RDC, Ecofin, RFI Économie, France 24, Le Monde, BBC, Africanews).
    version: 6,
    sql: `SELECT 1;`,
  },
];

export const NEWS_SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1].version;

/** Sources de départ : flux RSS vérifiés le 16 décembre 2026 (aucune publication automatique par défaut). */
export const DEFAULT_SOURCES: Array<{ id: string; name: string; url: string; siteUrl: string; notes: string; drcFocused?: boolean }> = [
  { id: "radio-okapi", name: "Radio Okapi", url: "https://www.radiookapi.net/rss.xml", siteUrl: "https://www.radiookapi.net", notes: "Radio des Nations unies en RDC." },
  { id: "actualite-cd", name: "Actualite.cd", url: "https://actualite.cd/rss.xml", siteUrl: "https://actualite.cd", notes: "Média en ligne congolais." },
  { id: "congo-profond", name: "Congo Profond", url: "https://congoprofond.net/feed/", siteUrl: "https://congoprofond.net", notes: "Média en ligne congolais." },
  { id: "environews-rdc", name: "Environews RDC", url: "https://environews-rdc.net/feed/", siteUrl: "https://environews-rdc.net", notes: "Environnement, aménagement, ressources." },
  { id: "beto-cd", name: "Beto.cd", url: "https://beto.cd/feed/", siteUrl: "https://beto.cd", notes: "Média en ligne congolais (ex-Politico.cd)." },
  { id: "financial-afrik", name: "Financial Afrik", url: "https://www.financialafrik.com/feed/", siteUrl: "https://www.financialafrik.com", notes: "Économie africaine : seuls les articles sur la RDC sont retenus.", drcFocused: false },
  { id: "rfi-afrique", name: "RFI Afrique", url: "https://www.rfi.fr/fr/afrique/rss", siteUrl: "https://www.rfi.fr/fr/afrique", notes: "Actualité africaine : seuls les articles sur la RDC sont retenus.", drcFocused: false },
  { id: "deskeco", name: "DeskEco", url: "https://deskeco.com/rss.xml", siteUrl: "https://deskeco.com", notes: "Économie, finance, infrastructures et immobilier en RDC." },
  { id: "le-potentiel", name: "Le Potentiel", url: "https://www.lepotentiel.cd/feed/", siteUrl: "https://www.lepotentiel.cd", notes: "Quotidien congolais (économie, société, infrastructures)." },
  { id: "politico-cd", name: "Politico.cd", url: "https://www.politico.cd/feed/", siteUrl: "https://www.politico.cd", notes: "Actualité politique, économique et institutionnelle en RDC." },
  { id: "mines-cd", name: "Mines.cd", url: "https://mines.cd/feed/", siteUrl: "https://mines.cd", notes: "Ressources, foncier, infrastructures et économie en RDC." },
  { id: "primature-rdc", name: "Primature RDC", url: "https://www.primature.gouv.cd/feed/", siteUrl: "https://www.primature.gouv.cd", notes: "Portail officiel du Gouvernement et des ministères de la RDC." },
  { id: "jeune-afrique", name: "Jeune Afrique", url: "https://www.jeuneafrique.com/feed/", siteUrl: "https://www.jeuneafrique.com", notes: "Actualité africaine : seuls les articles sur la RDC sont retenus.", drcFocused: false },
  { id: "senat-rdc", name: "Sénat RDC", url: "https://www.senat.cd/feed/", siteUrl: "https://www.senat.cd", notes: "Portail officiel du Sénat de la RDC (lois, foncier, urbanisme)." },
  { id: "ecofin", name: "Agence Ecofin", url: "https://www.ecofinagency.com/rss", siteUrl: "https://www.ecofinagency.com", notes: "Économie, finance et infrastructures : articles sur la RDC retenus.", drcFocused: false },
  { id: "africanews", name: "Africanews", url: "https://www.africanews.com/feed/rss", siteUrl: "https://www.africanews.com", notes: "Actualité africaine : articles sur la RDC retenus.", drcFocused: false },
  { id: "rfi-economie", name: "RFI Économie", url: "https://www.rfi.fr/fr/%C3%A9conomie/rss", siteUrl: "https://www.rfi.fr/fr/economie", notes: "Économie internationale et africaine : articles sur la RDC retenus.", drcFocused: false },
  { id: "lemonde-afrique", name: "Le Monde Afrique", url: "https://www.lemonde.fr/afrique/rss_full.xml", siteUrl: "https://www.lemonde.fr/afrique", notes: "Actualité africaine : articles sur la RDC retenus.", drcFocused: false },
  { id: "france24-afrique", name: "France 24 Afrique", url: "https://www.france24.com/fr/afrique/rss", siteUrl: "https://www.france24.com/fr/afrique", notes: "Actualité africaine : articles sur la RDC retenus.", drcFocused: false },
  { id: "bbc-afrique", name: "BBC Afrique", url: "https://www.bbc.com/afrique/index.xml", siteUrl: "https://www.bbc.com/afrique", notes: "Actualité africaine : articles sur la RDC retenus.", drcFocused: false },
];

const globalForNews = globalThis as unknown as { __actuhomeNewsReady?: Promise<void> };

async function migrate(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query(
      `CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`
    );
    const row = await client.query<{ value: string }>("SELECT value FROM app_meta WHERE key = 'news_schema_version'");
    const current = Number(row.rows[0]?.value ?? 0);
    for (const m of MIGRATIONS) {
      if (m.version <= current) continue;
      await client.query("BEGIN");
      try {
        await client.query(m.sql);
        if (m.version === 1) {
          for (const [i, c] of NEWS_CATEGORIES.entries()) {
            await client.query(
              `INSERT INTO news_categories (slug, label, description, sort_order) VALUES ($1, $2, $3, $4)
               ON CONFLICT (slug) DO UPDATE SET label = EXCLUDED.label, description = EXCLUDED.description, sort_order = EXCLUDED.sort_order`,
              [c.slug, c.label, c.description, i]
            );
          }
          for (const s of DEFAULT_SOURCES) {
            await client.query(
              `INSERT INTO news_sources (id, name, kind, url, site_url, notes, drc_focused) VALUES ($1, $2, 'rss', $3, $4, $5, $6)
               ON CONFLICT DO NOTHING`,
              [s.id, s.name, s.url, s.siteUrl, s.notes, s.drcFocused ?? true]
            );
          }
        }
        if (m.version === 4 || m.version === 5 || m.version === 6) {
          for (const s of DEFAULT_SOURCES) {
            await client.query(
              `INSERT INTO news_sources (id, name, kind, url, site_url, notes, drc_focused) VALUES ($1, $2, 'rss', $3, $4, $5, $6)
               ON CONFLICT DO NOTHING`,
              [s.id, s.name, s.url, s.siteUrl, s.notes, s.drcFocused ?? true]
            );
          }
        }
        await client.query(
          `INSERT INTO app_meta (key, value) VALUES ('news_schema_version', $1)
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
          [String(m.version)]
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

/** Base prête pour les actualités (migrations appliquées une seule fois par instance). */
export async function newsDb(): Promise<Pool> {
  const pool = await ensurePgReady();
  if (!globalForNews.__actuhomeNewsReady) {
    globalForNews.__actuhomeNewsReady = migrate(pool);
    globalForNews.__actuhomeNewsReady.catch(() => {
      globalForNews.__actuhomeNewsReady = undefined;
    });
  }
  await globalForNews.__actuhomeNewsReady;
  return pool;
}
