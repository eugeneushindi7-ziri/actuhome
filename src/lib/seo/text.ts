import type { Agency, Property } from "@/types/actuhome";
import { formatPrice } from "@/lib/whatsapp";

/** Textes SEO (titres, descriptions) construits à partir des vraies données de l'annonce. */

const TYPE_LABELS: Record<Property["propertyType"], string> = {
  maison: "Maison",
  appartement: "Appartement",
  studio: "Studio",
  bureau: "Bureau",
  terrain: "Parcelle",
};

const TRANSACTION_LABELS: Record<Property["transactionType"], string> = {
  vente: "à vendre",
  location: "à louer",
  colocation: "en colocation",
  terrain: "à vendre",
};

function clean(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

function truncate(text: string, max: number): string {
  const t = clean(text);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).trimEnd()}…`;
}

/** Ex. « Appartement à louer à Himbi, Goma ». */
/** « Goma / Katoyi » + « Goma » → « Katoyi, Goma » : la ville n'est pas répétée. */
export function placeLabel(neighborhood: string | undefined, city: string | undefined): string {
  const c = (city ?? "").trim();
  let n = (neighborhood ?? "").trim();
  if (c && n.toLowerCase().startsWith(c.toLowerCase())) n = n.slice(c.length).replace(/^[\s/,\-–]+/, "").trim();
  if (c && n.toLowerCase() === c.toLowerCase()) n = "";
  return [n, c].filter(Boolean).join(", ");
}

export function propertyHeadline(p: Property): string {
  const place = placeLabel(p.neighborhood, p.city);
  return `${TYPE_LABELS[p.propertyType] ?? "Bien"} ${TRANSACTION_LABELS[p.transactionType] ?? ""} à ${place}`.replace(/\s+/g, " ");
}

/** Description de 150 à 160 caractères environ : type, lieu, prix, caractéristiques, début du texte. */
export function describeProperty(p: Property): string {
  const specs = [
    p.bedrooms > 0 ? `${p.bedrooms} chambre${p.bedrooms > 1 ? "s" : ""}` : "",
    p.surfaceM2 > 0 ? `${p.surfaceM2} m²` : "",
  ].filter(Boolean);
  const head = `${propertyHeadline(p)} : ${formatPrice(p.price, p.pricePeriod, p.currency)}${specs.length ? `, ${specs.join(", ")}` : ""}.`;
  const raw = clean(p.description);
  const rest = raw === "Bien publié sur ActuHome." ? "" : raw;
  return truncate(rest ? `${head} ${rest}` : `${head} Contact direct sur WhatsApp avec ActuHome.`, 160);
}

export function describeAgency(a: Agency, activeCount: number): string {
  const kind = a.accountType === "agency" ? "Agence immobilière" : "Annonceur";
  const place = placeLabel(a.neighborhood, a.city);
  const count = activeCount > 0 ? ` ${activeCount} annonce${activeCount > 1 ? "s" : ""} disponible${activeCount > 1 ? "s" : ""}.` : "";
  const bio = clean(a.bio);
  return truncate(`${kind} à ${place} sur ActuHome.${count}${bio ? ` ${bio}` : ""}`, 160);
}
