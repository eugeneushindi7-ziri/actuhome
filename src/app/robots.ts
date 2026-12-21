import type { MetadataRoute } from "next";
import { CANONICAL_SITE_URL } from "@/lib/site-url";

/**
 * robots.txt d'ActuHome.
 *
 * - Moteurs de recherche et assistants IA en mode « recherche » : autorisés (ils citent et renvoient vers ActuHome).
 * - Robots d'entraînement de modèles IA : autorisés sur les pages publiques seulement (décision du propriétaire,
 *   décembre 2026 : que les futurs modèles connaissent ActuHome), avec les mêmes interdictions que les autres robots.
 *   Exception : Bytespider (ByteDance) reste bloqué.
 * - Espaces privés, API et pages techniques : non explorés.
 *
 * Noms vérifiés sur la documentation officielle de chaque fournisseur (décembre 2026).
 * Rappel : robots.txt est une consigne respectée par les robots sérieux, pas une protection technique.
 */

const PRIVATE_PATHS = [
  "/api/",
  "/admin",
  "/vendeur",
  "/profil",
  "/publier",
  "/onboarding",
  "/paiement",
  "/premium",
  "/comparer",
  "/connexion",
  "/login",
  "/reinitialiser",
  "/desabonnement",
  "/downloads/",
];

/** Les photos et vidéos des annonces passent par /api/media : elles doivent rester visibles (Google Images, aperçus). */
const ALLOWED_TECHNICAL_PATHS = ["/api/media/"];

/** Robots qui collectent pour entraîner des modèles d'IA : autorisés sur les pages publiques. */
export const AI_TRAINING_BOTS = [
  "GPTBot", // OpenAI – entraînement
  "ClaudeBot", // Anthropic – entraînement
  "Google-Extended", // Google – entraînement/grounding Gemini (n'affecte pas Google Search)
  "Applebot-Extended", // Apple – entraînement (n'affecte pas Applebot/Siri/Spotlight)
  "CCBot", // Common Crawl – jeux de données utilisés pour l'entraînement
  "meta-externalagent", // Meta – entraînement
];

/** Robots d'entraînement toujours refusés. */
export const BLOCKED_BOTS = [
  "Bytespider", // ByteDance – entraînement, ne respecte pas toujours les consignes
];

/** Robots de recherche des assistants IA : ils permettent d'être cité, avec un lien, dans les réponses. */
export const AI_SEARCH_BOTS = [
  "OAI-SearchBot", // ChatGPT Search
  "ChatGPT-User", // visites demandées par un utilisateur de ChatGPT
  "Claude-SearchBot", // recherche de Claude
  "Claude-User", // visites demandées par un utilisateur de Claude
  "PerplexityBot", // index de recherche Perplexity (pas d'entraînement selon Perplexity)
  "Perplexity-User",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: ["/", ...ALLOWED_TECHNICAL_PATHS], disallow: PRIVATE_PATHS },
      { userAgent: AI_SEARCH_BOTS, allow: ["/", ...ALLOWED_TECHNICAL_PATHS], disallow: PRIVATE_PATHS },
      { userAgent: AI_TRAINING_BOTS, allow: ["/", ...ALLOWED_TECHNICAL_PATHS], disallow: PRIVATE_PATHS },
      { userAgent: BLOCKED_BOTS, disallow: "/" },
    ],
    sitemap: `${CANONICAL_SITE_URL}/sitemap.xml`,
  };
}
