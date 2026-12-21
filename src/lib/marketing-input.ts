import { cleanLink } from "@/lib/site-settings";
import {
  MARKETING_AUDIENCES,
  MARKETING_KINDS,
  type CampaignInput,
  type MarketingAudience,
  type MarketingKind,
} from "@/lib/marketing-repo";

function text(value: unknown, max: number): string {
  return typeof value === "string"
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim().slice(0, max)
    : "";
}

/** Valide le contenu d'une campagne saisi dans l'espace administrateur. */
export function parseCampaignInput(
  body: Record<string, unknown>
): { ok: true; input: CampaignInput } | { ok: false; error: string } {
  const kind = (String(body.kind) in MARKETING_KINDS ? body.kind : "news") as MarketingKind;
  const audience = (String(body.audience) in MARKETING_AUDIENCES ? body.audience : "all") as MarketingAudience;
  const imageUrl = cleanLink(body.imageUrl);
  const input: CampaignInput = {
    name: text(body.name, 120),
    subject: text(body.subject, 150),
    preheader: text(body.preheader, 150),
    kind,
    headline: text(body.headline, 150),
    body: text(body.body, 8000),
    imageUrl: imageUrl.startsWith("/") ? "" : imageUrl,
    ctaLabel: text(body.ctaLabel, 40),
    ctaUrl: cleanLink(body.ctaUrl),
    promoCode: text(body.promoCode, 30).toUpperCase().replace(/[^A-Z0-9-_]/g, ""),
    promoDetail: text(body.promoDetail, 120),
    audience,
  };
  if (!input.subject) return { ok: false, error: "L'objet de l'e-mail est obligatoire." };
  if (!input.headline) return { ok: false, error: "Le titre est obligatoire." };
  if (!input.body) return { ok: false, error: "Le message est obligatoire." };
  if (input.ctaLabel && !input.ctaUrl) {
    return { ok: false, error: "Le lien du bouton doit commencer par / (page du site) ou https://." };
  }
  if (!input.name) input.name = input.subject;
  return { ok: true, input };
}
