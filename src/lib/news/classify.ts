import crypto from "crypto";
import {
  DRC_CONTEXT_WORDS,
  DRC_NEWS_CITIES,
  DRC_PROVINCES,
  NEWS_CATEGORIES,
  type NewsCategorySlug,
} from "@/lib/news/taxonomy";

/**
 * Tri par règles, sans IA : pertinence immobilière, catégorie, lieu explicitement cité, doublons.
 * Sert de premier filtre (aucun appel payant pour un article sans rapport) et de solution de repli
 * quand l'IA n'est pas configurée.
 */

/** Minuscules, sans accents, apostrophes et tirets unifiés. */
export function normalizeText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’`´]/g, "'")
    .replace(/[‐-―]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

function containsTerm(haystack: string, term: string): boolean {
  const t = normalizeText(term).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${t}($|[^a-z0-9])`).test(haystack);
}

export type RuleClassification = {
  /** 0 à 1 : densité de vocabulaire immobilier. */
  score: number;
  /** L'article mentionne la RDC (pays, ville ou province). */
  inDrc: boolean;
  category: NewsCategorySlug | null;
  matchedTerms: string[];
  city: string | null;
  province: string | null;
};

export function classifyByRules(title: string, excerpt: string): RuleClassification {
  const titleN = normalizeText(title);
  const all = normalizeText(`${title} ${excerpt}`);

  const perCategory = NEWS_CATEGORIES.map((c) => {
    let points = 0;
    const matched: string[] = [];
    for (const k of c.keywords) {
      const inTitle = containsTerm(titleN, k);
      const inText = inTitle || containsTerm(all, k);
      if (inText) {
        // Un terme dans le titre compte double ; les expressions de plusieurs mots sont plus parlantes.
        points += (inTitle ? 2 : 1) * (k.includes(" ") ? 1.5 : 1);
        matched.push(k);
      }
    }
    return { slug: c.slug as NewsCategorySlug, points, matched };
  }).sort((a, b) => b.points - a.points);

  const best = perCategory[0];
  const totalPoints = perCategory.reduce((s, c) => s + c.points, 0);
  const place = detectPlace(`${title} ${excerpt}`);
  const inDrc = DRC_CONTEXT_WORDS.some((w) => containsTerm(all, w)) || Boolean(place.city || place.province);

  return {
    score: Math.min(1, totalPoints / 6),
    inDrc,
    category: best.points > 0 ? best.slug : null,
    matchedTerms: [...new Set(perCategory.flatMap((c) => c.matched))],
    city: place.city,
    province: place.province,
  };
}

/** Ville et province seulement si elles sont écrites dans le texte (jamais déduites). */
export function detectPlace(text: string): { city: string | null; province: string | null } {
  const n = normalizeText(text);
  const city = DRC_NEWS_CITIES.find((c) => containsTerm(n, c.name));
  // « Kinshasa » est à la fois ville et province : la province n'est retenue que si elle est écrite.
  const province = DRC_PROVINCES.find((p) => containsTerm(n, p)) ?? null;
  return { city: city?.name ?? null, province: province ?? (city && city.name === "Kinshasa" ? "Kinshasa" : null) };
}

/** Orthographe officielle d'une ville ou d'une province (« Sud‑Kivu » avec un tiret spécial → « Sud-Kivu »). */
export function canonicalPlace(name: string | null | undefined): string | null {
  if (!name) return null;
  const n = normalizeText(name);
  const province = DRC_PROVINCES.find((p) => normalizeText(p) === n);
  if (province) return province;
  const city = DRC_NEWS_CITIES.find((c) => normalizeText(c.name) === n);
  return city ? city.name : name.trim();
}

/** Le lieu proposé (par l'IA) est-il réellement écrit dans le texte source ? */
export function isPlaceMentioned(place: string | null | undefined, text: string): boolean {
  if (!place) return false;
  return containsTerm(normalizeText(text), place);
}

/* ------------------------------------------------------------------ */
/* Doublons                                                            */
/* ------------------------------------------------------------------ */

/** Adresse canonique : sans paramètres de suivi ni fragment, hôte sans « www. ». */
export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw);
    u.hash = "";
    for (const key of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|amp$)/i.test(key)) u.searchParams.delete(key);
    }
    u.hostname = u.hostname.replace(/^www\./, "");
    u.protocol = "https:";
    return u.toString().replace(/\/$/, "");
  } catch {
    return raw.trim();
  }
}

export function urlHash(raw: string): string {
  return crypto.createHash("sha256").update(canonicalUrl(raw)).digest("hex");
}

const STOP_WORDS = new Set(
  "le la les un une des du de d l et a au aux en dans sur pour par avec sans ce cette ces son sa ses leur leurs qui que quoi dont ou est sont a ont plus moins tres rdc".split(" ")
);

/** Mots significatifs du titre (pour comparer deux titres). */
export function titleTokens(title: string): string[] {
  return normalizeText(title)
    .replace(/[^a-z0-9 ]/g, " ")
    .split(" ")
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));
}

/** Clé de titre : mots significatifs triés (même titre repris par deux médias → même clé). */
export function titleKey(title: string): string {
  return [...new Set(titleTokens(title))].sort().join(" ");
}

/** Similarité de Jaccard entre deux titres (0 à 1). */
export function titleSimilarity(a: string, b: string): number {
  const A = new Set(titleTokens(a));
  const B = new Set(titleTokens(b));
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter += 1;
  return inter / (A.size + B.size - inter);
}

export const DUPLICATE_SIMILARITY = 0.72;

/* ------------------------------------------------------------------ */
/* Garde-fous contre l'invention de faits                              */
/* ------------------------------------------------------------------ */

/** Nombres présents dans un texte (« 35,3 millions », « 4.178 », « 2026 » → 35.3, 4178, 2026). */
export function extractNumbers(text: string): string[] {
  const matches = text.match(/\d[\d\s.,]*\d|\d/g) ?? [];
  return matches.map((m) => m.replace(/\s/g, "").replace(/[.,](?=\d{3}(\D|$))/g, "").replace(",", "."));
}

/**
 * Chaque nombre du résumé doit figurer dans le texte source. Un résumé qui contient un chiffre
 * absent de la source est rejeté (il pourrait être inventé).
 */
export function unsupportedNumbers(summary: string, source: string): string[] {
  const available = new Set(extractNumbers(source));
  return extractNumbers(summary).filter((n) => !available.has(n));
}

/** Racine d'un mot (6 premières lettres) : « mobilisé » et « mobilisation » se rejoignent. */
function stem(word: string): string {
  return word.length > 6 ? word.slice(0, 6) : word;
}

/**
 * Phrases du résumé qui ne s'appuient pas sur la source : moins de la moitié de leurs mots significatifs
 * figurent dans le titre ou l'extrait (ex. « Cette initiative vise à améliorer les conditions de vie »).
 */
export function unsupportedSentences(summary: string, source: string): string[] {
  const available = new Set(titleTokens(source).map(stem));
  const sentences = summary.match(/[^.!?…]+[.!?…]*/g) ?? [];
  return sentences
    .map((s) => s.trim())
    .filter((s) => {
      const words = titleTokens(s).map(stem);
      if (words.length < 3) return false;
      const found = words.filter((w) => available.has(w)).length;
      return found / words.length < 0.5;
    });
}

/** Adresse lisible pour une page d'article : « titre-court-abc123 ». */
export function newsSlug(title: string, id: string): string {
  const base = normalizeText(title)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .split("-")
    .slice(0, 10)
    .join("-");
  return `${base || "actualite"}-${id.replace(/-/g, "").slice(0, 8)}`;
}
