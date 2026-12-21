import { PricePeriod } from "@/types/actuhome";
import { DEFAULT_CURRENCY } from "@/lib/rdc";

export function formatPrice(price: number, period: PricePeriod = "total", currency = DEFAULT_CURRENCY): string {
  const formatted = new Intl.NumberFormat("fr-FR").format(price);
  if (period === "mois") return `${formatted} ${currency}/mois`;
  if (period === "jour") return `${formatted} ${currency}/jour`;
  return `${formatted} ${currency}`;
}

export function formatCompactPrice(price: number): string {
  if (price >= 1_000_000_000) {
    return `${(price / 1_000_000_000).toFixed(1).replace(".0", "")}Md`;
  }
  if (price >= 1_000_000) {
    return `${(price / 1_000_000).toFixed(1).replace(".0", "")}M`;
  }
  if (price >= 1_000) {
    return `${Math.round(price / 1_000)}K`;
  }
  return `${price}`;
}

export function formatRelativeDate(isoDate: string): string {
  const now = Date.now();
  const then = new Date(isoDate).getTime();
  const diffMin = Math.max(1, Math.floor((now - then) / 60000));
  if (diffMin < 60) return `Il y a ${diffMin} min`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `Il y a ${diffHours} h`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Hier";
  if (diffDays < 7) return `Il y a ${diffDays} j`;
  return new Date(isoDate).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
  });
}

export function buildWhatsAppUrl(params: {
  phoneWhatsapp: string;
  title: string;
  refCode: string;
  neighborhood: string;
  priceFormatted: string;
  propertyUrl: string;
}): string {
  const cleanPhone = params.phoneWhatsapp.replace(/[^\d]/g, "");
  const message = `Bonjour, je vous contacte depuis ActuHome concernant votre bien "${params.title}" (Réf. #${params.refCode}) situé à ${params.neighborhood} au prix de ${params.priceFormatted}. Est-il toujours disponible ? Lien : ${params.propertyUrl}`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}

export function buildAgencyWhatsAppUrl(params: {
  phoneWhatsapp: string;
  agencyName: string;
  storyCaption?: string;
}): string {
  const cleanPhone = params.phoneWhatsapp.replace(/[^\d]/g, "");
  const message = params.storyCaption
    ? `Bonjour ${params.agencyName}, je vous contacte depuis votre Story ActuHome : "${params.storyCaption}". Pouvez-vous m'en dire plus ?`
    : `Bonjour ${params.agencyName}, je vous contacte depuis votre profil ActuHome pour obtenir des informations sur vos biens disponibles.`;
  return `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;
}
