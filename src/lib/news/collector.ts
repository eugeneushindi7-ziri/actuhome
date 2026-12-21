import crypto from "crypto";
import { analyzeArticle, newsAiModel, newsAiProvider, NewsAiRateLimitError, type NewsAnalysis } from "@/lib/news/ai";
import {
  DUPLICATE_SIMILARITY,
  classifyByRules,
  newsSlug,
  titleKey,
  titleSimilarity,
  urlHash,
} from "@/lib/news/classify";
import { clip, parseFeed, parsePageMeta, type FeedItem } from "@/lib/news/feed-parser";
import { fetchText, SourceFetchError } from "@/lib/news/http";
import { copyNewsImage } from "@/lib/news/images";
import {
  acquireCollectionLock,
  applyAnalysisResult,
  dueSources,
  getNewsSettings,
  listArticlesNeedingImage,
  listUnanalyzedPending,
  markImageChecked,
  setStoredImage,
  type NewsSettings,
  existingUrlHashes,
  insertArticle,
  insertFetchLog,
  lastCollectionAt,
  recentKeptTitles,
  recordSourceResult,
  releaseCollectionLock,
  type NewArticle,
  type NewsSource,
} from "@/lib/news/repo";

/**
 * Collecte des actualités : pour chaque source à jour d'être relue, lecture du flux (ou de la page de
 * liste), écart des doublons et des articles sans rapport, analyse par l'IA si elle est configurée,
 * puis enregistrement « à valider » — ou publication automatique pour les sources de confiance qui
 * l'autorisent, quand toutes les règles strictes sont respectées.
 */

const MAX_ITEMS_PER_SOURCE = 25;
const MAX_AGE_DAYS = 30;
const MAX_PAGE_LOOKUPS_PER_SOURCE = 8;
const MAX_AI_CALLS_PER_RUN = 40;
/** Groq, offre gratuite : environ 8 000 tokens par minute ; un appel en consomme environ 1 000. */
const GROQ_MAX_CALLS_PER_RUN = 20;
const GROQ_DELAY_MS = 8_000;
/** Seuils de pertinence. */
const RULES_DISCARD_BELOW = 0.25;
const AI_DISCARD_BELOW = 0.5;
const AUTO_PUBLISH_MIN = 0.8;

export type CollectionTrigger = "cron" | "admin" | "visite";

export type CollectionReport = {
  runId: string;
  skipped?: "locked";
  sources: Array<{ source: string; status: string; found: number; added: number; published: number; message: string }>;
  aiCalls: number;
  /** Articles en attente analysés après coup : publiés, écartés, toujours à valider. */
  backlog?: { analyzed: number; published: number; discarded: number };
  imagesCopied?: number;
  durationMs: number;
};

type RunState = {
  runId: string;
  trigger: CollectionTrigger;
  deadline: number;
  aiCalls: number;
  aiPaused: boolean;
  recentTitles: Array<{ id: string; title: string; originalTitle: string }>;
  settings: NewsSettings;
};

/** Méthode « html » : liens d'articles trouvés sur la page de liste, puis métadonnées publiques de chaque page. */
async function readHtmlSource(source: NewsSource): Promise<FeedItem[]> {
  if (!source.linkPattern) throw new SourceFetchError("Méthode HTML : motif des liens d'articles manquant.");
  let pattern: RegExp;
  try {
    pattern = new RegExp(source.linkPattern, "i");
  } catch {
    throw new SourceFetchError("Méthode HTML : motif des liens invalide.");
  }
  const { text, finalUrl } = await fetchText(source.url);
  const host = new URL(finalUrl).hostname;
  const links = new Set<string>();
  for (const m of text.matchAll(/<a\b[^>]*href=["']([^"'#]+)["']/gi)) {
    try {
      const u = new URL(m[1], finalUrl);
      if (u.hostname === host && pattern.test(u.pathname + u.search)) links.add(u.toString());
    } catch {
      /* lien illisible : ignoré */
    }
    if (links.size >= 12) break;
  }
  const items: FeedItem[] = [];
  for (const link of links) {
    try {
      const page = await fetchText(link);
      const meta = parsePageMeta(page.text, page.finalUrl);
      if (!meta.title) continue;
      items.push({
        guid: link,
        title: clip(meta.title, 300),
        link: page.finalUrl,
        publishedAt: meta.publishedAt,
        excerpt: clip(meta.description ?? "", 700),
        imageUrl: meta.imageUrl,
        categories: [],
      });
    } catch {
      /* page refusée ou injoignable : on passe à la suivante */
    }
  }
  return items;
}

async function readSource(source: NewsSource): Promise<FeedItem[]> {
  if (source.kind === "html") return readHtmlSource(source);
  const { text, finalUrl } = await fetchText(source.url, "application/rss+xml, application/atom+xml, application/xml, text/xml");
  const items = parseFeed(text, finalUrl);
  if (items.length === 0 && !/<(rss|feed|rdf)\b/i.test(text.slice(0, 2000))) {
    throw new SourceFetchError("L'adresse ne renvoie pas un flux RSS ou Atom.");
  }
  return items;
}

/** Complète un extrait vide (ou une image manquante) avec les métadonnées publiques de la page. */
async function enrichFromPage(item: FeedItem): Promise<FeedItem> {
  try {
    const page = await fetchText(item.link);
    const meta = parsePageMeta(page.text, page.finalUrl);
    return {
      ...item,
      excerpt: item.excerpt || clip(meta.description ?? "", 700),
      imageUrl: item.imageUrl ?? meta.imageUrl,
      publishedAt: item.publishedAt ?? meta.publishedAt,
    };
  } catch {
    return item;
  }
}

/**
 * Publication sans intervention humaine : autorisée par le réglage général « validation par l'IA »
 * ou par la source (fiable + publication automatique), et seulement si TOUTES les règles strictes passent.
 */
export function decideStatus(input: {
  source: Pick<NewsSource, "trusted" | "autoPublish" | "drcFocused"> | null;
  settings: NewsSettings;
  analysis: NewsAnalysis | null;
  inDrc: boolean;
  summaryOk: boolean;
}): { status: "published" | "pending"; auto: boolean } {
  const { source, analysis } = input;
  const allowed = input.settings.aiAutoValidate || Boolean(source?.trusted && source?.autoPublish);
  const strictOk =
    allowed &&
    analysis !== null &&
    analysis.relevant &&
    analysis.relevanceScore >= AUTO_PUBLISH_MIN &&
    analysis.warnings.length === 0 &&
    input.summaryOk &&
    (source?.drcFocused !== false || input.inDrc);
  return strictOk ? { status: "published", auto: true } : { status: "pending", auto: false };
}

async function processSource(source: NewsSource, state: RunState) {
  const started = new Date();
  const counters = { found: 0, added: 0, duplicate: 0, discarded: 0, pending: 0, published: 0, ai: 0 };
  const notes: string[] = [];
  let status: "success" | "partial" | "error" = "success";

  try {
    const cutoff = Date.now() - MAX_AGE_DAYS * 86_400_000;
    const items = (await readSource(source))
      .filter((i) => !i.publishedAt || new Date(i.publishedAt).getTime() >= cutoff)
      .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
      .slice(0, MAX_ITEMS_PER_SOURCE);
    counters.found = items.length;

    const hashes = new Map(items.map((i) => [i, urlHash(i.link)] as const));
    const existing = await existingUrlHashes([...hashes.values()]);
    let lookups = 0;

    for (let item of items) {
      if (Date.now() > state.deadline) {
        status = "partial";
        notes.push("Temps de collecte écoulé : la suite sera traitée au prochain passage.");
        break;
      }
      const hash = hashes.get(item)!;
      if (existing.has(hash)) {
        counters.duplicate += 1;
        continue;
      }
      if ((!item.excerpt || (source.useImages && !item.imageUrl)) && lookups < MAX_PAGE_LOOKUPS_PER_SOURCE * 2) {
        lookups += 1;
        item = await enrichFromPage(item);
      }

      const rules = classifyByRules(item.title, `${item.excerpt} ${item.categories.join(" ")}`);
      const id = crypto.randomUUID();
      const base: NewArticle = {
        id,
        sourceId: source.id,
        sourceName: source.name,
        guid: item.guid,
        url: item.link,
        urlHash: hash,
        titleKey: titleKey(item.title),
        originalTitle: item.title,
        originalExcerpt: item.excerpt,
        title: item.title,
        summary: clip(item.excerpt, 420),
        summaryOrigin: "source",
        categorySlug: rules.category,
        city: rules.city,
        province: rules.province,
        topics: [],
        relevanceScore: rules.score,
        relevanceReason: rules.matchedTerms.length ? `Termes repérés : ${rules.matchedTerms.slice(0, 6).join(", ")}` : "",
        qualityWarnings: [],
        imageUrl: item.imageUrl,
        publishedAt: item.publishedAt,
        status: "pending",
        discardReason: "",
        duplicateOf: null,
        autoPublished: false,
        slug: newsSlug(item.title, id),
        aiModel: null,
        aiError: "",
      };

      // 1. Filtres gratuits (aucun appel à l'IA pour un article manifestement hors sujet).
      if (rules.score === 0) {
        base.status = "discarded";
        base.discardReason = "Aucun vocabulaire immobilier dans le titre ou l'extrait.";
      } else if (!source.drcFocused && !rules.inDrc) {
        base.status = "discarded";
        base.discardReason = "L'article ne mentionne pas la RDC.";
      } else {
        // 2. Même sujet déjà collecté (repris par un autre média ou republié) ?
        const twin = state.recentTitles.find(
          (t) => titleSimilarity(t.originalTitle, item.title) >= DUPLICATE_SIMILARITY || titleSimilarity(t.title, item.title) >= DUPLICATE_SIMILARITY
        );
        if (twin) {
          base.status = "discarded";
          base.discardReason = "Doublon d'un article déjà collecté.";
          base.duplicateOf = twin.id;
        }
      }

      // 3. Analyse par l'IA (si configurée) des articles restants.
      let analysis: NewsAnalysis | null = null;
      const provider = newsAiProvider();
      if (base.status === "pending" && provider && !state.aiPaused && state.aiCalls < aiBudget()) {
        // Groq (offre gratuite) : quota par minute serré, les appels sont espacés.
        if (provider === "groq" && state.aiCalls > 0) await new Promise((r) => setTimeout(r, GROQ_DELAY_MS));
        state.aiCalls += 1;
        counters.ai += 1;
        try {
          analysis = await analyzeArticle({ title: item.title, excerpt: item.excerpt, sourceName: source.name });
          base.aiModel = newsAiModel();
          base.relevanceScore = analysis.relevanceScore;
          base.relevanceReason = analysis.relevanceReason;
          base.topics = analysis.topics;
          base.categorySlug = analysis.category;
          base.city = analysis.city ?? base.city;
          base.province = analysis.province ?? base.province;
          base.qualityWarnings = analysis.warnings;
          if (!analysis.relevant || analysis.relevanceScore < AI_DISCARD_BELOW) {
            base.status = "discarded";
            base.discardReason = `Jugé hors sujet par l'IA : ${analysis.relevanceReason}`;
          } else if (analysis.warnings.some((w) => w.startsWith("Chiffres") || w.startsWith("Résumé trop court"))) {
            // Résumé non fidèle ou vidé par les garde-fous : on garde l'extrait de la source, l'article reste à valider.
            base.summary = clip(item.excerpt, 420);
          } else {
            base.title = analysis.title;
            base.summary = analysis.summary;
            base.summaryOrigin = "ai";
          }
        } catch (error) {
          base.aiError = error instanceof Error ? error.message.slice(0, 300) : "Erreur de l'IA";
          if (error instanceof NewsAiRateLimitError) {
            // Quota atteint : plus d'appel à l'IA pendant ce passage, les articles restent à valider.
            state.aiPaused = true;
            notes.push("Quota de l'IA atteint : les articles suivants restent à valider sans analyse.");
          } else {
            notes.push(`IA indisponible pour « ${clip(item.title, 60)} » : ${base.aiError}`);
          }
          status = "partial";
        }
      } else if (base.status === "pending" && rules.score < RULES_DISCARD_BELOW) {
        base.status = "discarded";
        base.discardReason = "Pertinence immobilière trop faible (tri par règles).";
      }

      if (base.status === "pending") {
        const decision = decideStatus({
          source,
          settings: state.settings,
          analysis,
          inDrc: rules.inDrc,
          summaryOk: base.summaryOrigin === "ai" && base.summary.length >= 80,
        });
        base.status = decision.status;
        base.autoPublished = decision.auto;
      }

      if (await insertArticle(base)) {
        // Image copiée dans le stockage d'ActuHome, seulement si la source l'autorise.
        if (source.useImages && base.imageUrl && base.status !== "discarded") {
          const stored = await copyNewsImage(base.id, base.imageUrl);
          if (stored) await setStoredImage(base.id, stored);
        }
        counters.added += 1;
        if (base.status === "discarded") counters.discarded += 1;
        if (base.status === "pending") counters.pending += 1;
        if (base.status === "published") counters.published += 1;
        if (base.status === "pending" || base.status === "published") {
          state.recentTitles.unshift({ id: base.id, title: base.title, originalTitle: base.originalTitle });
        }
      } else {
        counters.duplicate += 1;
      }
    }
    await recordSourceResult(source.id, true);
  } catch (error) {
    status = "error";
    const message = error instanceof Error ? error.message : String(error);
    notes.push(message);
    await recordSourceResult(source.id, false, message);
  }

  await insertFetchLog({
    runId: state.runId,
    sourceId: source.id,
    sourceName: source.name,
    trigger: state.trigger,
    status,
    itemsFound: counters.found,
    itemsNew: counters.added,
    itemsDuplicate: counters.duplicate,
    itemsDiscarded: counters.discarded,
    itemsPending: counters.pending,
    itemsPublished: counters.published,
    aiCalls: counters.ai,
    message: notes.join(" · "),
    startedAt: started,
    durationMs: Date.now() - started.getTime(),
  });

  return { source: source.name, status, found: counters.found, added: counters.added, published: counters.published, message: notes.join(" · ") };
}

function aiBudget(): number {
  return newsAiProvider() === "groq" ? GROQ_MAX_CALLS_PER_RUN : MAX_AI_CALLS_PER_RUN;
}

/**
 * Articles restés « à valider » sans analyse (collectés avant l'activation de l'IA, ou quota atteint) :
 * l'IA les analyse avec les mêmes règles, et les publie elle-même si la validation automatique est permise.
 */
async function processBacklog(state: RunState): Promise<{ analyzed: number; published: number; discarded: number }> {
  const result = { analyzed: 0, published: 0, discarded: 0 };
  const provider = newsAiProvider();
  if (!provider || state.aiPaused) return result;
  const room = aiBudget() - state.aiCalls;
  if (room <= 0) return result;
  for (const article of await listUnanalyzedPending(room)) {
    if (Date.now() > state.deadline || state.aiPaused) break;
    if (provider === "groq" && state.aiCalls > 0) await new Promise((r) => setTimeout(r, GROQ_DELAY_MS));
    state.aiCalls += 1;
    try {
      const analysis = await analyzeArticle({ title: article.originalTitle, excerpt: article.originalExcerpt, sourceName: article.sourceName });
      const rules = classifyByRules(article.originalTitle, article.originalExcerpt);
      const offTopic = !analysis.relevant || analysis.relevanceScore < AI_DISCARD_BELOW;
      const unreliable = analysis.warnings.some((w) => w.startsWith("Chiffres") || w.startsWith("Résumé trop court"));
      const summaryOrigin: "ai" | "source" = offTopic || unreliable ? "source" : "ai";
      const summary = summaryOrigin === "ai" ? analysis.summary : article.summary;
      const decision = offTopic
        ? { status: "discarded" as const, auto: false }
        : decideStatus({
            source: article.source,
            settings: state.settings,
            analysis,
            inDrc: rules.inDrc,
            summaryOk: summaryOrigin === "ai" && summary.length >= 80,
          });
      await applyAnalysisResult(article.id, {
        status: decision.status,
        title: summaryOrigin === "ai" ? analysis.title : article.title,
        summary,
        summaryOrigin,
        categorySlug: analysis.category,
        city: analysis.city ?? article.city,
        province: analysis.province ?? article.province,
        topics: analysis.topics,
        relevanceScore: analysis.relevanceScore,
        relevanceReason: analysis.relevanceReason,
        qualityWarnings: analysis.warnings,
        discardReason: offTopic ? `Jugé hors sujet par l'IA : ${analysis.relevanceReason}` : "",
        autoPublished: decision.auto,
        aiModel: newsAiModel(),
        aiError: "",
      });
      result.analyzed += 1;
      if (decision.status === "published") result.published += 1;
      if (decision.status === "discarded") result.discarded += 1;
    } catch (error) {
      if (error instanceof NewsAiRateLimitError) state.aiPaused = true;
      else console.warn("Analyse différée impossible.", error instanceof Error ? error.message : error);
    }
  }
  return result;
}

/** Copie les photos manquantes ; si l'adresse de la photo est inconnue, elle est lue sur la page de l'article. */
async function copyMissingImages(state: RunState): Promise<number> {
  let copied = 0;
  for (const item of await listArticlesNeedingImage(20)) {
    if (Date.now() > state.deadline) break;
    let imageUrl = item.imageUrl;
    if (!imageUrl) {
      try {
        const page = await fetchText(item.pageUrl);
        imageUrl = parsePageMeta(page.text, page.finalUrl).imageUrl;
      } catch {
        imageUrl = null;
      }
    }
    const stored = imageUrl ? await copyNewsImage(item.id, imageUrl) : null;
    if (stored) {
      await setStoredImage(item.id, stored);
      copied += 1;
    } else {
      await markImageChecked(item.id, imageUrl);
    }
  }
  return copied;
}

export async function runNewsCollection(options: {
  trigger: CollectionTrigger;
  sourceId?: string;
  force?: boolean;
  budgetMs?: number;
}): Promise<CollectionReport> {
  const started = Date.now();
  const runId = crypto.randomUUID();
  if (!(await acquireCollectionLock(runId))) {
    return { runId, skipped: "locked", sources: [], aiCalls: 0, durationMs: 0 };
  }
  const state: RunState = {
    runId,
    trigger: options.trigger,
    deadline: started + (options.budgetMs ?? 240_000),
    aiCalls: 0,
    aiPaused: false,
    recentTitles: [],
    settings: { aiAutoValidate: false },
  };
  const report: CollectionReport = { runId, sources: [], aiCalls: 0, durationMs: 0 };
  try {
    state.settings = await getNewsSettings();
    state.recentTitles = await recentKeptTitles();
    const sources = await dueSources(Boolean(options.force), options.sourceId);
    for (const source of sources) {
      if (Date.now() > state.deadline) break;
      report.sources.push(await processSource(source, state));
    }
    // Avec le temps restant : articles en attente jamais analysés, puis images à copier.
    if (!options.sourceId) {
      report.backlog = await processBacklog(state);
      report.imagesCopied = await copyMissingImages(state);
    }
  } finally {
    await releaseCollectionLock(runId);
  }
  report.aiCalls = state.aiCalls;
  report.durationMs = Date.now() - started;
  return report;
}

/** Collecte « au passage » : lancée après la visite d'une page d'actualités si la dernière date de plus de 2 h. */
export async function collectIfStale(maxAgeMs = 2 * 3600_000): Promise<void> {
  // Jamais pendant la compilation (pages pré-générées) : seulement pour de vraies visites.
  if (process.env.NEXT_PHASE === "phase-production-build") return;
  try {
    const last = await lastCollectionAt();
    if (last && Date.now() - last.getTime() < maxAgeMs) return;
    await runNewsCollection({ trigger: "visite", budgetMs: 200_000 });
  } catch (error) {
    console.error("Collecte d'actualités impossible.", error instanceof Error ? error.message : error);
  }
}

/** Test d'une source sans rien enregistrer (bouton « Tester » de l'administration). */
export async function previewSource(source: Pick<NewsSource, "kind" | "url" | "linkPattern">) {
  const items = await readSource({ ...(source as NewsSource), drcFocused: true });
  return items.slice(0, 10).map((i) => {
    const rules = classifyByRules(i.title, `${i.excerpt} ${i.categories.join(" ")}`);
    return { title: i.title, link: i.link, publishedAt: i.publishedAt, excerpt: clip(i.excerpt, 200), score: rules.score, category: rules.category };
  });
}
