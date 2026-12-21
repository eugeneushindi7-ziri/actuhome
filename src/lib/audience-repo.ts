import { ensurePgReady } from "@/lib/postgres-db";
import { SOURCE_KIND_LABELS, type SourceKind, type VisitSource } from "@/lib/audience";

/**
 * Stockage des totaux d'audience. Table indépendante, créée à la première utilisation :
 * aucune autre table n'est modifiée. Une ligne = un total pour un jour donné.
 */
const CREATE_SQL = `
  CREATE TABLE IF NOT EXISTS site_visits_daily (
    day DATE NOT NULL,
    page_group TEXT NOT NULL,
    source_kind TEXT NOT NULL,
    source TEXT NOT NULL,
    device TEXT NOT NULL,
    page_views INTEGER NOT NULL DEFAULT 0,
    entries INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, page_group, source_kind, source, device)
  );
  CREATE INDEX IF NOT EXISTS idx_site_visits_day ON site_visits_daily(day DESC);
`;

const globalForAudience = globalThis as unknown as { __actuhomeAudienceReady?: Promise<void> };

async function ready() {
  const pool = await ensurePgReady();
  if (!globalForAudience.__actuhomeAudienceReady) {
    globalForAudience.__actuhomeAudienceReady = pool.query(CREATE_SQL).then(() => undefined);
    globalForAudience.__actuhomeAudienceReady.catch(() => {
      globalForAudience.__actuhomeAudienceReady = undefined;
    });
  }
  await globalForAudience.__actuhomeAudienceReady;
  return pool;
}

/**
 * Ajoute une page vue. `entry` = première page d'une visite (arrivée depuis l'extérieur) :
 * c'est elle qui porte la source (Google, ChatGPT…). Les pages suivantes sont « internes ».
 */
export async function recordVisit(visit: { pageGroup: string; source: VisitSource; device: string; entry: boolean }) {
  const pool = await ready();
  await pool.query(
    `INSERT INTO site_visits_daily (day, page_group, source_kind, source, device, page_views, entries)
     VALUES ((NOW() AT TIME ZONE 'Africa/Kinshasa')::date, $1, $2, $3, $4, 1, $5)
     ON CONFLICT (day, page_group, source_kind, source, device)
     DO UPDATE SET page_views = site_visits_daily.page_views + 1,
                   entries = site_visits_daily.entries + EXCLUDED.entries`,
    [visit.pageGroup, visit.source.kind, visit.source.source, visit.device, visit.entry ? 1 : 0]
  );
}

async function inOrder<T>(tasks: Array<() => Promise<T>>): Promise<T[]> {
  const out: T[] = [];
  for (const task of tasks) out.push(await task());
  return out;
}

type Row = { label: string; entries: number; page_views: number };

export type AudienceSummary = {
  days: number;
  totals: { entries: number; pageViews: number; searchEntries: number; aiEntries: number; mobileShare: number };
  previous: { entries: number; searchEntries: number; aiEntries: number };
  daily: Array<{ day: string; entries: number; pageViews: number }>;
  byKind: Array<{ kind: SourceKind; label: string; entries: number }>;
  bySource: Array<{ kind: SourceKind; source: string; entries: number }>;
  byPage: Array<{ page: string; entries: number; pageViews: number }>;
  events: { whatsappClicks: number; propertyViews: number };
};

export async function getAudienceSummary(days: number): Promise<AudienceSummary> {
  const pool = await ready();
  const span = Math.min(Math.max(Math.round(days), 1), 365);
  const since = `((NOW() AT TIME ZONE 'Africa/Kinshasa')::date - ($1::int - 1))`;
  const prevSince = `((NOW() AT TIME ZONE 'Africa/Kinshasa')::date - (2 * $1::int - 1))`;
  const n = (v: unknown) => Number(v ?? 0);

  // Une seule connexion, requêtes l'une après l'autre : léger pour la base.
  const client = await pool.connect();
  let results;
  try {
  results = await inOrder<{ rows: Array<Record<string, unknown>> }>([
    () => client.query(
      `SELECT COALESCE(SUM(entries),0) AS entries, COALESCE(SUM(page_views),0) AS page_views,
              COALESCE(SUM(entries) FILTER (WHERE source_kind='search'),0) AS search,
              COALESCE(SUM(entries) FILTER (WHERE source_kind='ai'),0) AS ai,
              COALESCE(SUM(page_views) FILTER (WHERE device='mobile'),0) AS mobile
         FROM site_visits_daily WHERE day >= ${since}`,
      [span]
    ),
    () => client.query(
      `SELECT COALESCE(SUM(entries),0) AS entries,
              COALESCE(SUM(entries) FILTER (WHERE source_kind='search'),0) AS search,
              COALESCE(SUM(entries) FILTER (WHERE source_kind='ai'),0) AS ai
         FROM site_visits_daily WHERE day >= ${prevSince} AND day < ${since}`,
      [span]
    ),
    () => client.query(
      `SELECT to_char(day,'YYYY-MM-DD') AS label, SUM(entries) AS entries, SUM(page_views) AS page_views
         FROM site_visits_daily WHERE day >= ${since} GROUP BY day ORDER BY day`,
      [span]
    ),
    () => client.query(
      `SELECT source_kind AS label, SUM(entries) AS entries, SUM(page_views) AS page_views
         FROM site_visits_daily WHERE day >= ${since} AND source_kind <> 'internal'
         GROUP BY source_kind ORDER BY SUM(entries) DESC`,
      [span]
    ),
    () => client.query(
      `SELECT source_kind, source, SUM(entries) AS entries
         FROM site_visits_daily WHERE day >= ${since} AND source_kind <> 'internal'
         GROUP BY source_kind, source HAVING SUM(entries) > 0 ORDER BY SUM(entries) DESC LIMIT 15`,
      [span]
    ),
    () => client.query(
      `SELECT page_group AS label, SUM(entries) AS entries, SUM(page_views) AS page_views
         FROM site_visits_daily WHERE day >= ${since}
         GROUP BY page_group ORDER BY SUM(page_views) DESC`,
      [span]
    ),
    () => client
      .query(
        `SELECT COUNT(*) FILTER (WHERE event_type IN ('whatsapp_click','story_whatsapp_click')) AS whatsapp,
                COUNT(*) FILTER (WHERE event_type = 'property_view') AS views
           FROM analytics_events WHERE created_at >= NOW() - ($1::int * INTERVAL '1 day')`,
        [span]
      )
      .catch(() => ({ rows: [{ whatsapp: 0, views: 0 }] })),
  ]);
  } finally {
    client.release();
  }
  const [totals, previous, daily, byKind, bySource, byPage, events] = results;

  const t = totals.rows[0] ?? {};
  const p = previous.rows[0] ?? {};
  const pageViews = n(t.page_views);
  return {
    days: span,
    totals: {
      entries: n(t.entries),
      pageViews,
      searchEntries: n(t.search),
      aiEntries: n(t.ai),
      mobileShare: pageViews > 0 ? n(t.mobile) / pageViews : 0,
    },
    previous: { entries: n(p.entries), searchEntries: n(p.search), aiEntries: n(p.ai) },
    daily: (daily.rows as Row[]).map((r) => ({ day: r.label, entries: n(r.entries), pageViews: n(r.page_views) })),
    byKind: (byKind.rows as Row[]).map((r) => ({
      kind: r.label as SourceKind,
      label: SOURCE_KIND_LABELS[r.label as SourceKind] ?? r.label,
      entries: n(r.entries),
    })),
    bySource: bySource.rows.map((r) => ({
      kind: r.source_kind as SourceKind,
      source: String(r.source),
      entries: n(r.entries),
    })),
    byPage: (byPage.rows as Row[]).map((r) => ({ page: r.label, entries: n(r.entries), pageViews: n(r.page_views) })),
    events: { whatsappClicks: n(events.rows[0]?.whatsapp), propertyViews: n(events.rows[0]?.views) },
  };
}
