import type { SourceInput } from "@/lib/news/repo";

/** Validation des sources saisies dans l'administration. */
export function parseSourceInput(body: unknown, partial: boolean): { ok: true; value: Partial<SourceInput> } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Requête invalide." };
  const b = body as Record<string, unknown>;
  const out: Partial<SourceInput> = {};

  if (b.name !== undefined || !partial) {
    const name = typeof b.name === "string" ? b.name.trim() : "";
    if (name.length < 2 || name.length > 80) return { ok: false, error: "Nom de la source : 2 à 80 caractères." };
    out.name = name;
  }
  if (b.kind !== undefined || !partial) {
    if (b.kind !== "rss" && b.kind !== "html") return { ok: false, error: "Méthode : RSS ou page HTML." };
    out.kind = b.kind;
  }
  for (const key of ["url", "siteUrl"] as const) {
    if (b[key] === undefined && (partial || key === "siteUrl")) continue;
    const raw = typeof b[key] === "string" ? (b[key] as string).trim() : "";
    if (key === "siteUrl" && raw === "") {
      out.siteUrl = "";
      continue;
    }
    try {
      const u = new URL(raw);
      if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
      out[key] = u.toString();
    } catch {
      return { ok: false, error: key === "url" ? "Adresse du flux ou de la page invalide." : "Adresse du site invalide." };
    }
  }
  if (b.linkPattern !== undefined) {
    const pattern = typeof b.linkPattern === "string" ? b.linkPattern.trim() : "";
    if (pattern.length > 200) return { ok: false, error: "Motif des liens trop long." };
    try {
      if (pattern) new RegExp(pattern);
    } catch {
      return { ok: false, error: "Motif des liens invalide (expression régulière)." };
    }
    out.linkPattern = pattern;
  }
  if (out.kind === "html" && !partial && !out.linkPattern) {
    return { ok: false, error: "Méthode HTML : indiquez le motif des liens d'articles (ex. ^/actualites/)." };
  }
  for (const key of ["trusted", "autoPublish", "useImages", "drcFocused", "enabled"] as const) {
    if (b[key] !== undefined) {
      if (typeof b[key] !== "boolean") return { ok: false, error: `Valeur invalide : ${key}.` };
      out[key] = b[key] as boolean;
    }
  }
  if (b.fetchIntervalMinutes !== undefined) {
    const n = Number(b.fetchIntervalMinutes);
    if (!Number.isInteger(n) || n < 30 || n > 10080) return { ok: false, error: "Fréquence : entre 30 minutes et 7 jours." };
    out.fetchIntervalMinutes = n;
  }
  if (b.notes !== undefined) out.notes = typeof b.notes === "string" ? b.notes.trim().slice(0, 500) : "";
  if (out.autoPublish && out.trusted === false) return { ok: false, error: "La publication automatique exige une source de confiance." };
  return { ok: true, value: out };
}
