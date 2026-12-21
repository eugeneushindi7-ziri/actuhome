import { deliverPurchaseReceipt } from "@/lib/auth-delivery";
import { classifyGetapayStatus, fetchGetapayCharge, getGetapayConfig } from "@/lib/getapay";
import { pgRepo } from "@/lib/postgres-db";

/** Envoie le reçu d'achat (sans jamais faire échouer l'activation). */
export async function sendPurchaseReceipt(reference: string): Promise<void> {
  try {
    const receipt = await pgRepo.getPaymentReceipt(reference);
    if (!receipt) return;
    await deliverPurchaseReceipt({
      to: receipt.email,
      fullName: receipt.fullName,
      offerCode: receipt.offerCode,
      amountMinor: receipt.amountMinor,
      currency: receipt.currency,
      reference,
      paymentMethod: receipt.paymentMethod,
      paidAt: receipt.paidAt,
      endsAt: receipt.endsAt,
      propertyTitle: receipt.propertyTitle,
    });
  } catch (error) {
    console.error("Reçu d'achat non envoyé.", error);
  }
}

/**
 * Interroge Getapay pour une commande encore en attente et applique son statut final
 * (même traitement sécurisé que le webhook : contrôle du montant et de la devise).
 * Renvoie le nouveau statut, ou null si rien n'a changé.
 */
export async function reconcilePaymentWithGetapay(
  reference: string
): Promise<"paid" | "failed" | "cancelled" | null> {
  const config = getGetapayConfig();
  if (!config) return null;
  const charge = await fetchGetapayCharge(config.apiKey, reference);
  if (!charge || (charge.reference && charge.reference !== reference)) return null;
  const outcome = classifyGetapayStatus(charge.status);
  if (!outcome) return null;
  // Validation uniquement avec montant et devise vérifiables.
  if (outcome === "paid" && (typeof charge.amount !== "number" || !charge.currency)) return null;
  const settled = await pgRepo.settleGetapayPayment({
    reference,
    eventType: outcome === "paid" ? "payment.completed" : "payment.failed",
    eventId: `${reference}:status-check:${charge.status ?? outcome}`,
    providerTransactionId: charge.id,
    amount: outcome === "paid" ? charge.amount : undefined,
    currency: outcome === "paid" ? charge.currency : undefined,
    cancelled: outcome === "cancelled",
  });
  if (settled === "paid") {
    await sendPurchaseReceipt(reference);
    return "paid";
  }
  if (settled === "failed" || settled === "cancelled") return settled;
  return null;
}
