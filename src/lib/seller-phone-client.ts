/** Appels navigateur vers /api/auth/seller-phone (vérification WhatsApp). */

export type PhoneCodeRequest = { destination: string; developmentCode?: string };

export async function requestSellerPhoneCode(phone: string): Promise<PhoneCodeRequest> {
  const response = await fetch("/api/auth/seller-phone", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "request", phone }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || "Impossible d'envoyer le code WhatsApp.");
  }
  return result as PhoneCodeRequest;
}

export async function verifySellerPhoneCode(phone: string, code: string): Promise<void> {
  const response = await fetch("/api/auth/seller-phone", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "verify", phone, code }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || "Le code WhatsApp est invalide.");
  }
}
