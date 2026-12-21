import type { TransactionType } from "@/types/actuhome";

/**
 * Règles de qualité des annonces, partagées par le formulaire et l'API.
 * Une annonce décrite précisément est mieux comprise par les visiteurs, Google, Bing et les assistants IA.
 */

export function descriptionLength(text: string): number {
  return text.replace(/\s+/g, " ").trim().length;
}

/**
 * Prix probablement faux (oubli de zéros, prix par mois saisi pour une vente…). Simple avertissement :
 * le vendeur peut publier quand même. Seuils en USD uniquement (pas de taux de change inventé pour le CDF).
 */
export function priceWarning(transactionType: TransactionType, price: number, currency: string): string | null {
  if (currency !== "USD" || !Number.isFinite(price) || price <= 0) return null;
  const isSale = transactionType === "vente" || transactionType === "terrain";
  if (isSale && price < 500) {
    return `Un prix de vente de ${price} USD est très bas : vérifiez qu'il ne manque pas de zéros.`;
  }
  if (!isSale && price < 10) {
    return `Un loyer de ${price} USD par mois est très bas : vérifiez le montant.`;
  }
  return null;
}
