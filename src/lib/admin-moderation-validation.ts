export type ReportModerationAction =
  | "dismiss"
  | "suspend_property"
  | "suspend_agency"
  | "revoke_badge";

type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: string };

function isRecord(input: unknown): input is Record<string, unknown> {
  return Boolean(input) && typeof input === "object" && !Array.isArray(input);
}

export function validateReportModeration(
  input: unknown
): ValidationResult<{ id: string; action: ReportModerationAction }> {
  if (!isRecord(input)) {
    return { ok: false, error: "Action de modération invalide." };
  }
  const id = typeof input.id === "string" ? input.id.trim() : "";
  const actions = new Set<ReportModerationAction>([
    "dismiss",
    "suspend_property",
    "suspend_agency",
    "revoke_badge",
  ]);
  if (!id || id.length > 128) {
    return { ok: false, error: "L’identifiant du signalement est invalide." };
  }
  if (
    typeof input.action !== "string" ||
    !actions.has(input.action as ReportModerationAction)
  ) {
    return { ok: false, error: "Action de modération invalide." };
  }
  return {
    ok: true,
    value: { id, action: input.action as ReportModerationAction },
  };
}

export function validateAgencyModeration(
  input: unknown
): ValidationResult<{
  id: string;
  isVerified?: boolean;
  isSuspended?: boolean;
}> {
  if (!isRecord(input)) {
    return { ok: false, error: "Action de modération invalide." };
  }
  const id = typeof input.id === "string" ? input.id.trim() : "";
  if (!id || id.length > 128) {
    return { ok: false, error: "L’identifiant du profil vendeur est invalide." };
  }

  const hasVerified = input.isVerified !== undefined;
  const hasSuspended = input.isSuspended !== undefined;
  if (
    (hasVerified && typeof input.isVerified !== "boolean") ||
    (hasSuspended && typeof input.isSuspended !== "boolean")
  ) {
    return { ok: false, error: "Le statut de modération est invalide." };
  }
  if (!hasVerified && !hasSuspended) {
    return { ok: false, error: "Aucune modification de modération demandée." };
  }

  return {
    ok: true,
    value: {
      id,
      isVerified: hasVerified ? input.isVerified as boolean : undefined,
      isSuspended: hasSuspended ? input.isSuspended as boolean : undefined,
    },
  };
}
