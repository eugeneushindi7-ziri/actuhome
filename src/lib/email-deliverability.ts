/**
 * Analyse d'un e-mail marketing avant envoi : repère ce que les filtres
 * anti-spam (Gmail, Yahoo, Outlook) pénalisent dans l'objet et le contenu.
 * Pur et sans dépendance : utilisé côté admin pour guider la rédaction.
 */

export type DeliverabilityInput = {
  subject: string;
  preheader?: string;
  headline: string;
  body: string;
  imageUrl?: string;
  ctaUrl?: string;
  promoCode?: string;
};

export type DeliverabilityIssue = {
  id: string;
  level: "high" | "medium" | "low";
  message: string;
};

export type DeliverabilityReport = {
  score: number;
  grade: "excellent" | "good" | "risky";
  issues: DeliverabilityIssue[];
};

/** Expressions typiques des spams (minuscules, sans accents). */
const SPAM_PHRASES = [
  "gratuit",
  "100 %",
  "100%",
  "urgent",
  "gagnez",
  "gagner de l'argent",
  "argent facile",
  "cliquez ici",
  "cliquez maintenant",
  "offre limitee",
  "derniere chance",
  "dernier jour",
  "ne manquez pas",
  "felicitations",
  "vous avez gagne",
  "sans risque",
  "garanti",
  "meilleur prix",
  "prix casse",
  "incroyable",
  "achetez maintenant",
  "agissez maintenant",
  "promo exceptionnelle",
  "remboursement",
  "free",
  "winner",
  "cash",
  "$$$",
];

const SHORTENERS = /\b(bit\.ly|tinyurl\.com|goo\.gl|t\.co|ow\.ly|is\.gd|cutt\.ly|rebrand\.ly|shorturl\.at)\b/i;

const WEIGHT = { high: 20, medium: 10, low: 4 } as const;

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’`]/g, "'");
}

function countEmojis(text: string): number {
  return (text.match(/\p{Extended_Pictographic}/gu) || []).length;
}

/** Texte visible du message, sans le balisage **gras**. */
function plainBody(body: string): string {
  return body.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
}

export function analyzeDeliverability(input: DeliverabilityInput): DeliverabilityReport {
  const issues: DeliverabilityIssue[] = [];
  const add = (id: string, level: DeliverabilityIssue["level"], message: string) => issues.push({ id, level, message });

  const subject = input.subject.replace(/\{prenom\}/gi, "Marie").trim();
  const letters = subject.replace(/[^\p{L}]/gu, "");
  const upper = letters.replace(/[^\p{Lu}]/gu, "");

  if (subject.length > 70) add("subject_long", "medium", "Objet trop long : visez moins de 60 caractères.");
  if (letters.length >= 8 && upper.length / letters.length > 0.35) {
    add("subject_caps", "high", "Objet en MAJUSCULES : c'est l'un des signaux de spam les plus forts.");
  }
  const bangs = (subject.match(/!/g) || []).length;
  if (bangs >= 2) add("subject_bangs", "high", "Plusieurs « ! » dans l'objet : gardez-en un au maximum, idéalement aucun.");
  else if (bangs === 1) add("subject_bang", "low", "Un « ! » dans l'objet : un objet sans ponctuation forte passe mieux.");
  if (/[%$€]|\bfc\b|\bcdf\b/i.test(subject)) {
    add("subject_money", "medium", "Prix, « % » ou devise dans l'objet : gardez-les plutôt dans le message.");
  }
  if (countEmojis(subject) > 1) add("subject_emoji", "low", "Plusieurs émojis dans l'objet : un seul au maximum.");

  const haystack = normalize([subject, input.preheader || "", input.headline, input.body].join(" \n "));
  const found = SPAM_PHRASES.filter((phrase) => {
    const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, "u").test(haystack);
  });
  if (found.length) {
    add(
      "spam_words",
      found.length >= 3 ? "high" : "medium",
      `Expressions souvent filtrées : ${found.slice(0, 5).map((w) => `« ${w} »`).join(", ")}. Reformulez de façon plus naturelle.`
    );
  }

  const body = plainBody(input.body);
  if (body.length < 160) {
    add("body_short", "medium", "Message très court : les e-mails avec peu de texte sont plus souvent classés en spam (visez 3 à 5 phrases).");
  }
  if (input.imageUrl && body.length < 300) {
    add("image_ratio", "medium", "Image avec peu de texte : ajoutez du texte, les filtres se méfient des e-mails surtout visuels.");
  }

  const links = (input.body.match(/https?:\/\/\S+/gi) || []).length + (input.ctaUrl ? 1 : 0);
  if (links > 3) add("links_many", "medium", "Trop de liens : limitez-vous au bouton et à un ou deux liens.");
  if (SHORTENERS.test(`${input.body} ${input.ctaUrl || ""}`)) {
    add("shortener", "high", "Lien raccourci (bit.ly…) : très pénalisé. Utilisez le lien complet.");
  }
  if (/http:\/\//i.test(`${input.body} ${input.ctaUrl || ""}`)) {
    add("insecure_link", "low", "Lien en http:// : préférez https://.");
  }

  if (!/\{prenom\}/i.test(`${input.subject} ${input.headline} ${input.body}`)) {
    add("no_personalization", "low", "Ajoutez {prenom} dans le titre ou le message : un e-mail personnalisé inspire plus confiance.");
  }
  if (!input.preheader?.trim()) {
    add("no_preheader", "low", "Ajoutez un texte d'aperçu : il complète l'objet dans la boîte de réception.");
  }

  const penalty = issues.reduce((sum, issue) => sum + WEIGHT[issue.level], 0);
  const score = Math.max(0, 100 - penalty);
  const hasHigh = issues.some((issue) => issue.level === "high");
  const grade = !hasHigh && score >= 85 ? "excellent" : !hasHigh && score >= 65 ? "good" : "risky";
  const order = { high: 0, medium: 1, low: 2 } as const;
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { score, grade, issues };
}
