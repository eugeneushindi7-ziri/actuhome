/**
 * Détection de l'opérateur Mobile Money à partir du numéro congolais.
 * Préfixes nationaux (après +243) : Vodacom M-Pesa 81-83, Orange Money 80/84/85/89,
 * Airtel Money 97-99. Africell (90, 91) n'est pas pris en charge par Getapay.
 * Module sans dépendance serveur : utilisable dans le navigateur et dans l'API.
 */
export type DrcMobileOperator = "MPESA" | "AIRTEL" | "ORANGE";

export const DRC_OPERATOR_LABELS: Record<DrcMobileOperator, string> = {
  MPESA: "Vodacom M-Pesa",
  AIRTEL: "Airtel Money",
  ORANGE: "Orange Money",
};

const PREFIXES: Record<string, DrcMobileOperator> = {
  "81": "MPESA",
  "82": "MPESA",
  "83": "MPESA",
  "80": "ORANGE",
  "84": "ORANGE",
  "85": "ORANGE",
  "89": "ORANGE",
  "97": "AIRTEL",
  "98": "AIRTEL",
  "99": "AIRTEL",
};

/** Partie nationale à 9 chiffres (ex. « 812345678 »), ou null. */
export function drcNationalNumber(value: string): string | null {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("00243")) digits = digits.slice(5);
  else if (digits.startsWith("243")) digits = digits.slice(3);
  else if (digits.startsWith("0")) digits = digits.slice(1);
  return /^\d{9}$/.test(digits) ? digits : null;
}

export function detectDrcOperator(value: string): DrcMobileOperator | null {
  const national = drcNationalNumber(value);
  if (!national) return null;
  return PREFIXES[national.slice(0, 2)] ?? null;
}
