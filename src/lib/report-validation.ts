import type { ReportReason } from "../types/actuhome";

const REPORT_REASONS = new Set<ReportReason>([
  "fraud",
  "already_sold",
  "wrong_price",
  "duplicate",
  "inappropriate",
]);

export interface NewReportInput {
  propertyId: string;
  agencyId: string;
  reporterName: string;
  reason: ReportReason;
  details: string;
}

export type ReportValidationResult =
  | { ok: true; value: NewReportInput }
  | { ok: false; error: string };

export function validateNewReport(input: unknown): ReportValidationResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, error: "Données de signalement invalides." };
  }

  const body = input as Record<string, unknown>;
  const propertyId =
    typeof body.propertyId === "string" ? body.propertyId.trim() : "";
  const agencyId =
    typeof body.agencyId === "string" ? body.agencyId.trim() : "";
  const reporterName =
    typeof body.reporterName === "string"
      ? body.reporterName.trim()
      : "Visiteur ActuHome";
  const details = typeof body.details === "string" ? body.details.trim() : "";

  if (!propertyId || propertyId.length > 120 || !agencyId || agencyId.length > 120) {
    return {
      ok: false,
      error: "Le bien et le profil vendeur sont requis.",
    };
  }
  if (body.reporterName !== undefined && typeof body.reporterName !== "string") {
    return { ok: false, error: "Le nom du signalant est invalide." };
  }
  if (!reporterName || reporterName.length > 120) {
    return { ok: false, error: "Le nom du signalant est invalide." };
  }
  if (typeof body.reason !== "string" || !REPORT_REASONS.has(body.reason as ReportReason)) {
    return { ok: false, error: "Le motif du signalement est invalide." };
  }
  if (body.details !== undefined && typeof body.details !== "string") {
    return { ok: false, error: "Les détails du signalement sont invalides." };
  }
  if (details.length > 2000) {
    return {
      ok: false,
      error: "Les détails du signalement ne peuvent pas dépasser 2 000 caractères.",
    };
  }

  return {
    ok: true,
    value: {
      propertyId,
      agencyId,
      reporterName,
      reason: body.reason as ReportReason,
      details,
    },
  };
}
