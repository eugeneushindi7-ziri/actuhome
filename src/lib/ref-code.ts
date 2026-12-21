import crypto from "crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Référence publique d'annonce : AH- suivi de 6 caractères lisibles (32^6 ≈ 1 milliard). */
export function generatePropertyRefCode(): string {
  let code = "";
  for (const byte of crypto.randomBytes(6)) code += ALPHABET[byte % ALPHABET.length];
  return `AH-${code}`;
}
