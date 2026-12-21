/**
 * Mesure d'audience interne d'ActuHome, sans cookie ni identifiant.
 *
 * Seuls des totaux journaliers sont conservés : jour × groupe de pages × source × appareil.
 * Aucune adresse IP, aucun identifiant de visiteur, aucun user-agent n'est enregistré.
 */

export type SourceKind = "search" | "ai" | "social" | "direct" | "app" | "campaign" | "referral" | "internal";

export type VisitSource = { kind: SourceKind; source: string };

export const SOURCE_KIND_LABELS: Record<SourceKind, string> = {
  search: "Moteurs de recherche",
  ai: "Assistants IA",
  social: "Réseaux sociaux",
  direct: "Accès direct",
  app: "Application Android",
  campaign: "Campagnes (liens suivis)",
  referral: "Autres sites",
  internal: "Navigation interne",
};

/** Hôte (ou suffixe d'hôte) → nom affiché. L'ordre compte : le plus précis d'abord. */
const KNOWN_REFERRERS: Array<[RegExp, SourceKind, string]> = [
  [/(^|\.)chatgpt\.com$|(^|\.)chat\.openai\.com$/, "ai", "ChatGPT"],
  [/(^|\.)perplexity\.ai$/, "ai", "Perplexity"],
  [/(^|\.)claude\.ai$/, "ai", "Claude"],
  [/(^|\.)gemini\.google\.com$|(^|\.)bard\.google\.com$/, "ai", "Gemini"],
  [/(^|\.)copilot\.microsoft\.com$/, "ai", "Copilot"],
  [/(^|\.)chat\.deepseek\.com$/, "ai", "DeepSeek"],
  [/(^|\.)meta\.ai$/, "ai", "Meta AI"],
  [/(^|\.)google\.[a-z.]+$/, "search", "Google"],
  [/(^|\.)bing\.com$/, "search", "Bing"],
  [/(^|\.)duckduckgo\.com$/, "search", "DuckDuckGo"],
  [/(^|\.)search\.yahoo\.com$|(^|\.)yahoo\.com$/, "search", "Yahoo"],
  [/(^|\.)yandex\.[a-z.]+$/, "search", "Yandex"],
  [/(^|\.)ecosia\.org$/, "search", "Ecosia"],
  [/(^|\.)search\.brave\.com$/, "search", "Brave Search"],
  [/(^|\.)qwant\.com$/, "search", "Qwant"],
  [/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)fb\.me$/, "social", "Facebook"],
  [/(^|\.)instagram\.com$/, "social", "Instagram"],
  [/(^|\.)tiktok\.com$/, "social", "TikTok"],
  [/(^|\.)whatsapp\.com$|(^|\.)wa\.me$/, "social", "WhatsApp"],
  [/(^|\.)t\.co$|(^|\.)twitter\.com$|(^|\.)x\.com$/, "social", "X (Twitter)"],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, "social", "LinkedIn"],
  [/(^|\.)youtube\.com$|(^|\.)youtu\.be$/, "social", "YouTube"],
  [/(^|\.)telegram\.org$|(^|\.)t\.me$/, "social", "Telegram"],
  [/(^|\.)snapchat\.com$/, "social", "Snapchat"],
];

/** utm_source connus → même classement que les sites référents. */
const KNOWN_UTM: Record<string, VisitSource> = {
  chatgpt: { kind: "ai", source: "ChatGPT" },
  "chatgpt.com": { kind: "ai", source: "ChatGPT" },
  perplexity: { kind: "ai", source: "Perplexity" },
  google: { kind: "search", source: "Google" },
  bing: { kind: "search", source: "Bing" },
  facebook: { kind: "social", source: "Facebook" },
  instagram: { kind: "social", source: "Instagram" },
  tiktok: { kind: "social", source: "TikTok" },
  whatsapp: { kind: "social", source: "WhatsApp" },
};

const SAFE_LABEL = /^[a-z0-9][a-z0-9._-]{0,39}$/;

function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/**
 * Classe l'origine d'une visite.
 * - `utmSource` (lien suivi) l'emporte sur le site référent ;
 * - le site lui-même (et ses autres adresses) donne « navigation interne ».
 */
export function classifySource(input: {
  referrer?: string | null;
  utmSource?: string | null;
  isApp?: boolean;
  ownHosts: string[];
}): VisitSource {
  if (input.isApp) return { kind: "app", source: "Application Android" };

  const utm = (input.utmSource ?? "").trim().toLowerCase();
  if (utm) {
    if (KNOWN_UTM[utm]) return KNOWN_UTM[utm];
    return { kind: "campaign", source: SAFE_LABEL.test(utm) ? utm : "autre campagne" };
  }

  const host = hostOf(input.referrer);
  if (!host) return { kind: "direct", source: "Accès direct" };
  const own = input.ownHosts.map((h) => h.toLowerCase().replace(/^www\./, ""));
  if (own.includes(host)) return { kind: "internal", source: "ActuHome" };
  if (host === "android-app" || host.endsWith(".googlequicksearchbox")) return { kind: "search", source: "Google" };

  for (const [pattern, kind, name] of KNOWN_REFERRERS) {
    if (pattern.test(host)) return { kind, source: name };
  }
  return { kind: "referral", source: host.length <= 60 ? host : host.slice(-60) };
}

/** Groupes de pages publiques suivies. Les espaces privés ne sont pas mesurés (null). */
export function pageGroup(pathname: string): string | null {
  const p = pathname.split("?")[0].replace(/\/+$/, "") || "/";
  if (p === "/") return "Accueil";
  if (p.startsWith("/biens/")) return "Fiches annonces";
  if (p.startsWith("/agences/")) return "Profils vendeurs";
  if (p === "/carte") return "Carte";
  if (p === "/reels") return "Vidéos";
  if (p === "/tarifs") return "Tarifs";
  if (p === "/application") return "Application Android";
  if (p === "/a-propos") return "À propos";
  if (p === "/conditions" || p === "/confidentialite") return "Pages légales";
  return null;
}

export function deviceOf(userAgent: string | null | undefined): "mobile" | "ordinateur" {
  return /Mobi|Android|iPhone|iPad|iPod/i.test(userAgent ?? "") ? "mobile" : "ordinateur";
}

/** Robots et navigateurs automatisés : jamais comptés. */
export function isBotUserAgent(userAgent: string | null | undefined): boolean {
  const ua = userAgent ?? "";
  return !ua || /bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|facebookexternalhit|whatsapp|curl|wget|python|node-fetch|axios/i.test(ua);
}
