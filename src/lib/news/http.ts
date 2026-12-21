/**
 * Accès réseau poli vers les sources : robot identifié, délai maximal, taille maximale,
 * et respect du fichier robots.txt de chaque site (consulté et mis en cache 12 h).
 */

export const NEWS_BOT_NAME = "ActuHomeBot";
export const NEWS_USER_AGENT = `${NEWS_BOT_NAME}/1.0 (+https://actuhome.com/a-propos)`;
const MAX_BYTES = 3_000_000;
const TIMEOUT_MS = 15_000;

export class SourceFetchError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = "SourceFetchError";
  }
}

type RobotsRules = { disallow: string[]; allow: string[]; fetchedAt: number };
const robotsCache = new Map<string, RobotsRules>();
const ROBOTS_TTL = 12 * 3600_000;

/** Règles robots.txt qui s'appliquent à ActuHomeBot (groupe nommé, sinon groupe « * »). */
export function parseRobots(text: string, agent = NEWS_BOT_NAME): { disallow: string[]; allow: string[] } {
  const groups: Array<{ agents: string[]; disallow: string[]; allow: string[] }> = [];
  let current: { agents: string[]; disallow: string[]; allow: string[] } | null = null;
  let lastWasAgent = false;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], disallow: [], allow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current) continue;
    if (key === "disallow" && value) current.disallow.push(value);
    if (key === "allow" && value) current.allow.push(value);
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== "*" && agent.toLowerCase().includes(a)));
  const chosen = named.length ? named : groups.filter((g) => g.agents.includes("*"));
  return {
    disallow: chosen.flatMap((g) => g.disallow),
    allow: chosen.flatMap((g) => g.allow),
  };
}

function ruleMatches(rule: string, path: string): number {
  // Prise en charge de « * » et « $ » ; retourne la longueur de la règle si elle s'applique (la plus précise gagne).
  const pattern = rule.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  const re = new RegExp(`^${pattern.endsWith("\\$") ? pattern.slice(0, -2) + "$" : pattern}`);
  return re.test(path) ? rule.length : -1;
}

export function isPathAllowed(rules: { disallow: string[]; allow: string[] }, path: string): boolean {
  const deny = Math.max(-1, ...rules.disallow.map((r) => ruleMatches(r, path)));
  const allow = Math.max(-1, ...rules.allow.map((r) => ruleMatches(r, path)));
  return deny < 0 || allow >= deny;
}

async function robotsFor(origin: string): Promise<RobotsRules> {
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < ROBOTS_TTL) return cached;
  let rules: RobotsRules = { disallow: [], allow: [], fetchedAt: Date.now() };
  try {
    const res = await fetch(`${origin}/robots.txt`, {
      headers: { "user-agent": NEWS_USER_AGENT },
      signal: AbortSignal.timeout(8000),
      redirect: "follow",
    });
    if (res.ok) rules = { ...parseRobots((await res.text()).slice(0, 200_000)), fetchedAt: Date.now() };
    // 401/403 sur robots.txt : le site refuse les robots → on s'abstient.
    if (res.status === 401 || res.status === 403) rules = { disallow: ["/"], allow: [], fetchedAt: Date.now() };
  } catch {
    // robots.txt injoignable : on considère l'accès permis (usage courant), la page elle-même décidera.
  }
  robotsCache.set(origin, rules);
  return rules;
}

export async function assertRobotsAllowed(url: string): Promise<void> {
  const u = new URL(url);
  const rules = await robotsFor(u.origin);
  if (!isPathAllowed(rules, u.pathname + u.search)) {
    throw new SourceFetchError(`robots.txt de ${u.hostname} interdit l'accès à ${u.pathname}`);
  }
}

/** Télécharge un texte (flux ou page) après vérification de robots.txt. */
export async function fetchText(url: string, accept = "text/html,application/xhtml+xml"): Promise<{ text: string; finalUrl: string }> {
  const u = new URL(url);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new SourceFetchError("Adresse non prise en charge.");
  await assertRobotsAllowed(url);
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "user-agent": NEWS_USER_AGENT, accept, "accept-language": "fr,en;q=0.5" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      redirect: "follow",
    });
  } catch (error) {
    throw new SourceFetchError(`Site injoignable : ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!res.ok) throw new SourceFetchError(`Réponse HTTP ${res.status}`, res.status);
  const length = Number(res.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) throw new SourceFetchError("Réponse trop volumineuse.");
  const buffer = await res.arrayBuffer();
  if (buffer.byteLength > MAX_BYTES) throw new SourceFetchError("Réponse trop volumineuse.");
  const text = new TextDecoder("utf-8").decode(buffer);
  if (/Bot Verification|cf-challenge|captcha/i.test(text.slice(0, 5000)) && !/<(rss|feed|item)\b/i.test(text.slice(0, 5000))) {
    throw new SourceFetchError("Le site impose une vérification anti-robot : source à désactiver ou à remplacer.");
  }
  return { text, finalUrl: res.url || url };
}
