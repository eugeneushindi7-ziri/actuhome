import type { VerificationRequest } from "../types/actuhome";

type NewVerificationInput = Pick<
  VerificationRequest,
  | "agencyId"
  | "idDocumentName"
  | "registryDocumentName"
  | "addressProofName"
  | "registrationNumber"
  | "notes"
>;

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === "object" && !Array.isArray(input);
}

export function validateNewVerification(
  input: unknown
): ValidationResult<NewVerificationInput> {
  if (!isRecord(input)) {
    return { ok: false, error: "Données de vérification invalides." };
  }
  const agencyId =
    typeof input.agencyId === "string" ? input.agencyId.trim() : "";
  const idDocumentName =
    typeof input.idDocumentName === "string"
      ? input.idDocumentName.trim()
      : "";
  const addressProofName =
    typeof input.addressProofName === "string"
      ? input.addressProofName.trim()
      : "";
  const registryDocumentName =
    input.registryDocumentName === undefined
      ? undefined
      : typeof input.registryDocumentName === "string"
      ? input.registryDocumentName.trim()
      : null;
  const registrationNumber =
    input.registrationNumber === undefined
      ? undefined
      : typeof input.registrationNumber === "string"
      ? input.registrationNumber.trim()
      : null;
  const notes =
    input.notes === undefined
      ? undefined
      : typeof input.notes === "string"
      ? input.notes.trim()
      : null;

  if (!agencyId || agencyId.length > 128) {
    return { ok: false, error: "Le profil vendeur de la demande est invalide." };
  }
  if (!idDocumentName || idDocumentName.length > 180) {
    return { ok: false, error: "Le nom du document d’identité est invalide." };
  }
  if (!addressProofName || addressProofName.length > 180) {
    return { ok: false, error: "Le nom du justificatif d’adresse est invalide." };
  }
  if (
    registryDocumentName === null ||
    (registryDocumentName && registryDocumentName.length > 180)
  ) {
    return { ok: false, error: "Le nom du document d’enregistrement est invalide." };
  }
  if (
    registrationNumber === null ||
    (registrationNumber && registrationNumber.length > 100)
  ) {
    return { ok: false, error: "Le numéro d’enregistrement est invalide." };
  }
  if (notes === null || (notes && notes.length > 1000)) {
    return { ok: false, error: "Les notes ne peuvent pas dépasser 1 000 caractères." };
  }

  return {
    ok: true,
    value: {
      agencyId,
      idDocumentName,
      addressProofName,
      registryDocumentName: registryDocumentName || undefined,
      registrationNumber: registrationNumber || undefined,
      notes: notes || undefined,
    },
  };
}

export function validateVerificationDecision(input: unknown):
  | {
      ok: true;
      id: string;
      decision: "approved" | "rejected";
      rejectionReason?: string;
    }
  | { ok: false; error: string } {
  if (!isRecord(input)) {
    return { ok: false, error: "Décision de vérification invalide." };
  }
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const decision = input.decision;
  const rejectionReason =
    input.rejectionReason === undefined
      ? undefined
      : typeof input.rejectionReason === "string"
      ? input.rejectionReason.trim()
      : null;
  if (!id || id.length > 128) {
    return { ok: false, error: "L’identifiant de la demande est invalide." };
  }
  if (decision !== "approved" && decision !== "rejected") {
    return { ok: false, error: "Décision invalide." };
  }
  if (rejectionReason === null || (rejectionReason && rejectionReason.length > 500)) {
    return { ok: false, error: "Le motif de refus est invalide." };
  }
  if (decision === "rejected" && !rejectionReason) {
    return { ok: false, error: "Le motif de refus est obligatoire." };
  }
  return {
    ok: true,
    id,
    decision,
    rejectionReason: rejectionReason || undefined,
  };
}
