export interface RuntimeEnvironment {
  NODE_ENV?: string;
  ACTUHOME_SEED_DEMO_DATA?: string;
  DATABASE_URL?: string;
}

export function isDemoDataEnabled(
  environment: RuntimeEnvironment = process.env
): boolean {
  if (
    environment.NODE_ENV !== "development" ||
    environment.ACTUHOME_SEED_DEMO_DATA !== "true" ||
    !environment.DATABASE_URL
  ) {
    return false;
  }

  const hostname = new URL(environment.DATABASE_URL).hostname
    .replace(/^\[|\]$/g, "")
    .toLowerCase();

  return ["localhost", "127.0.0.1", "::1"].includes(hostname);
}

/**
 * Garde-fou : hors production (next dev, scripts locaux), on refuse de se connecter
 * à une base distante, pour ne jamais écrire dans les données réelles par erreur.
 * Exception volontaire : ACTUHOME_ALLOW_REMOTE_DB=true.
 */
export function assertSafeDatabaseTarget(
  environment: RuntimeEnvironment & { ACTUHOME_ALLOW_REMOTE_DB?: string; VERCEL?: string } = process.env
): void {
  if (
    environment.NODE_ENV === "production" ||
    environment.VERCEL === "1" ||
    environment.ACTUHOME_ALLOW_REMOTE_DB === "true" ||
    !environment.DATABASE_URL
  ) {
    return;
  }
  let hostname = "";
  try {
    hostname = new URL(environment.DATABASE_URL).hostname.replace(/^\[|\]$/g, "").toLowerCase();
  } catch {
    return;
  }
  if (!["localhost", "127.0.0.1", "::1"].includes(hostname)) {
    throw new Error(
      "Sécurité : DATABASE_URL pointe vers une base distante (production ?) alors que l'application tourne en développement. " +
        "Utilisez votre base locale (postgresql://…@127.0.0.1:5432/actuhome) ou définissez ACTUHOME_ALLOW_REMOTE_DB=true si c'est voulu."
    );
  }
}
