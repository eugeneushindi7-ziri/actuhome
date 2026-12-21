import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import * as z from "zod/v4";
import { NEWS_CATEGORIES, NEWS_CATEGORY_SLUGS } from "@/lib/news/taxonomy";
import { canonicalPlace, isPlaceMentioned, unsupportedNumbers, unsupportedSentences } from "@/lib/news/classify";

/**
 * Analyse d'un article par une IA : pertinence immobilière, catégorie, résumé professionnel en français,
 * lieu explicitement cité. Les clés restent côté serveur (variables Vercel), jamais dans le navigateur.
 *
 * Fournisseurs : Claude (ANTHROPIC_API_KEY) en priorité, sinon Groq (GROQ_API_KEY, modèle GROQ_MODEL).
 *
 * Garde-fous, quel que soit le modèle : l'IA ne reçoit que le titre et l'extrait publiés par la source ;
 * tout chiffre absent de la source, toute phrase qui ne s'appuie pas sur elle et tout lieu non écrit
 * sont retirés ou signalés, et l'article n'est alors jamais publié automatiquement.
 */

export type NewsAiProvider = "anthropic" | "groq";

const ANTHROPIC_MODEL = "claude-opus-5-5";
const GROQ_DEFAULT_MODEL = "openai/gpt-oss-120b";

export function newsAiProvider(): NewsAiProvider | null {
  if (process.env.ANTHROPIC_API_KEY?.trim()) return "anthropic";
  if (process.env.GROQ_API_KEY?.trim()) return "groq";
  return null;
}

export function isNewsAiConfigured(): boolean {
  return newsAiProvider() !== null;
}

export function newsAiModel(): string | null {
  const provider = newsAiProvider();
  if (provider === "anthropic") return ANTHROPIC_MODEL;
  if (provider === "groq") return process.env.GROQ_MODEL?.trim() || GROQ_DEFAULT_MODEL;
  return null;
}

/** Le fournisseur refuse temporairement (quota atteint) : la collecte arrête d'appeler l'IA pour ce passage. */
export class NewsAiRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number | null) {
    super("Quota de l'IA atteint : analyse reportée.");
    this.name = "NewsAiRateLimitError";
  }
}

const AnalysisSchema = z.object({
  relevant: z.boolean(),
  relevance_score: z.number(),
  relevance_reason: z.string(),
  category: z.enum(NEWS_CATEGORY_SLUGS),
  title: z.string(),
  summary: z.string(),
  city: z.string().nullable(),
  province: z.string().nullable(),
  topics: z.array(z.string()),
});
type RawAnalysis = z.infer<typeof AnalysisSchema>;

export type NewsAnalysis = {
  relevant: boolean;
  relevanceScore: number;
  relevanceReason: string;
  category: (typeof NEWS_CATEGORY_SLUGS)[number];
  title: string;
  summary: string;
  city: string | null;
  province: string | null;
  topics: string[];
  /** Problèmes détectés par les garde-fous (résumé à vérifier par un humain). */
  warnings: string[];
};

const SYSTEM_PROMPT = `Tu es l'éditeur de la rubrique « Actualités immobilières » d'ActuHome, une plateforme d'annonces immobilières en République démocratique du Congo (RDC).

Pour chaque article, tu reçois uniquement le titre et l'extrait publiés par le média source. Tu dois :
1. Décider s'il est pertinent pour un lecteur qui s'intéresse à l'immobilier en RDC : marché immobilier, foncier et réglementation foncière, construction et architecture, urbanisme et logement, investissement immobilier, infrastructures qui transforment les villes et la valeur des terrains (routes, ponts, électricité, eau), conseils immobiliers. Un article politique, sécuritaire, sportif ou de faits divers sans lien direct avec ces sujets n'est pas pertinent, même s'il parle de la RDC. Un article sur un autre pays n'est pertinent que s'il concerne directement la RDC.
2. Choisir la catégorie la plus juste parmi : ${NEWS_CATEGORIES.map((c) => `${c.slug} (${c.label})`).join(", ")}.
3. Proposer un titre clair en français, fidèle au titre d'origine, sans ajouter d'information.
4. Écrire un résumé professionnel en français de 2 à 3 phrases (au plus 500 caractères), neutre et factuel, qui ne reprend QUE ce que disent le titre et l'extrait.
5. Indiquer la ville et la province de la RDC seulement si elles sont écrites dans le titre ou l'extrait, sinon null.
6. Donner 1 à 5 mots-clés de sujet.

Règles absolues :
- N'invente rien : aucun fait, chiffre, montant, date, nom, citation ou déclaration qui ne figure pas dans le titre ou l'extrait.
- N'ajoute aucune phrase d'interprétation, d'objectif, de conséquence ou de contexte général (par exemple « cette initiative vise à améliorer… », « le projet s'inscrit dans une stratégie… », « cela devrait favoriser… ») si l'extrait ne le dit pas.
- Recopie les chiffres exactement comme dans la source.
- N'attribue aucune déclaration à une personne ou une institution si la source ne la cite pas.
- Si l'extrait est court, fais un résumé court : une seule phrase vaut mieux qu'une phrase inventée.
- Ne présente jamais l'information comme vérifiée par ActuHome.
- relevance_score va de 0 (sans rapport) à 1 (au cœur du sujet) ; relevance_reason explique la décision en une phrase.`;

const JSON_INSTRUCTIONS = `Réponds uniquement avec un objet JSON de cette forme exacte :
{"relevant": true|false, "relevance_score": nombre entre 0 et 1, "relevance_reason": "…", "category": "${NEWS_CATEGORY_SLUGS.join('"|"')}", "title": "…", "summary": "…", "city": "…" ou null, "province": "…" ou null, "topics": ["…"]}`;

function userMessage(input: { title: string; excerpt: string; sourceName: string }): string {
  return `Source : ${input.sourceName}\nTitre : ${input.title}\nExtrait : ${input.excerpt || "(aucun extrait publié)"}`;
}

/* ------------------------------------------------------------------ */
/* Fournisseurs                                                        */
/* ------------------------------------------------------------------ */

let anthropicClient: Anthropic | null = null;

async function callAnthropic(input: { title: string; excerpt: string; sourceName: string }): Promise<RawAnalysis> {
  anthropicClient ??= new Anthropic({ maxRetries: 2, timeout: 60_000 });
  const response = await anthropicClient.beta.messages.parse({
    model: ANTHROPIC_MODEL,
    max_tokens: 2000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(AnalysisSchema) },
    system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: userMessage(input) }],
  });
  if (response.stop_reason === "refusal") throw new Error("Analyse refusée par le modèle.");
  if (!response.parsed_output) throw new Error("Réponse de l'IA illisible.");
  return response.parsed_output;
}

async function callGroq(input: { title: string; excerpt: string; sourceName: string }): Promise<RawAnalysis> {
  const model = newsAiModel()!;
  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY!.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_completion_tokens: 1200,
      response_format: { type: "json_object" },
      ...(model.startsWith("openai/gpt-oss") ? { reasoning_effort: "low" } : {}),
      messages: [
        { role: "system", content: `${SYSTEM_PROMPT}\n\n${JSON_INSTRUCTIONS}` },
        { role: "user", content: userMessage(input) },
      ],
    }),
    signal: AbortSignal.timeout(45_000),
  });
  if (response.status === 429) {
    const retry = Number(response.headers.get("retry-after"));
    throw new NewsAiRateLimitError(Number.isFinite(retry) ? retry : null);
  }
  const payload = (await response.json().catch(() => null)) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  } | null;
  if (!response.ok) throw new Error(`Groq HTTP ${response.status} : ${payload?.error?.message?.slice(0, 200) ?? "erreur"}`);
  const content = payload?.choices?.[0]?.message?.content ?? "";
  let json: unknown;
  try {
    json = JSON.parse(content);
  } catch {
    throw new Error("Réponse de l'IA illisible (JSON invalide).");
  }
  const parsed = AnalysisSchema.safeParse(json);
  if (!parsed.success) throw new Error("Réponse de l'IA incomplète (champs manquants ou invalides).");
  return parsed.data;
}

/* ------------------------------------------------------------------ */
/* Analyse + garde-fous                                                */
/* ------------------------------------------------------------------ */

/** Applique les garde-fous à une réponse brute de l'IA (indépendant du fournisseur). */
export function checkAnalysis(out: RawAnalysis, input: { title: string; excerpt: string }): NewsAnalysis {
  const sourceText = `${input.title}\n${input.excerpt}`;
  const warnings: string[] = [];

  // 1. Phrases non fondées sur la source : retirées.
  let summary = out.summary.replace(/\s+/g, " ").trim();
  const unsupported = unsupportedSentences(summary, sourceText);
  if (unsupported.length) {
    for (const sentence of unsupported) summary = summary.replace(sentence, "").replace(/\s+/g, " ").trim();
    warnings.push(`Phrase(s) retirée(s) car absentes de la source : « ${unsupported.join(" » « ").slice(0, 300)} »`);
  }
  if (summary.length < 60) warnings.push("Résumé trop court après vérification : extrait de la source conservé.");
  else if (/(…|\.\.\.)$/.test(summary)) warnings.push("Résumé incomplet (se termine par « … ») : à relire avant publication.");

  // 2. Chiffres absents de la source.
  const missingNumbers = unsupportedNumbers(`${out.title} ${summary}`, sourceText);
  if (missingNumbers.length) warnings.push(`Chiffres absents de la source : ${missingNumbers.join(", ")}`);

  // 3. Lieux : seulement s'ils sont écrits dans la source.
  const city = isPlaceMentioned(out.city, sourceText) ? canonicalPlace(out.city) : null;
  const province = isPlaceMentioned(out.province, sourceText) ? canonicalPlace(out.province) : null;
  if (out.city && !city) warnings.push(`Ville « ${out.city} » non écrite dans la source : retirée.`);
  if (out.province && !province) warnings.push(`Province « ${out.province} » non écrite dans la source : retirée.`);

  return {
    relevant: out.relevant,
    relevanceScore: Math.max(0, Math.min(1, out.relevance_score)),
    relevanceReason: out.relevance_reason.slice(0, 300),
    category: out.category,
    title: out.title.trim().slice(0, 220) || input.title,
    summary: summary.slice(0, 800),
    city,
    province,
    topics: out.topics.map((t) => t.trim()).filter(Boolean).slice(0, 5),
    warnings,
  };
}

export async function analyzeArticle(input: { title: string; excerpt: string; sourceName: string }): Promise<NewsAnalysis> {
  const provider = newsAiProvider();
  if (!provider) throw new Error("Aucune IA configurée.");
  const raw = provider === "anthropic" ? await callAnthropic(input) : await callGroq(input);
  return checkAnalysis(raw, input);
}
