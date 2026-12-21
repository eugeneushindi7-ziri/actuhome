/**
 * ActuHome n'a qu'un seul administrateur : le compte propriétaire.
 * Son adresse peut être changée par la variable ACTUHOME_ADMIN_EMAIL (Vercel) ;
 * aucun autre compte ne peut obtenir le rôle « admin », même par la base de données.
 */
export const DEFAULT_OWNER_ADMIN_EMAIL = "actuhome@gmail.com";

export function getOwnerAdminEmail(): string {
  const configured = (process.env.ACTUHOME_ADMIN_EMAIL || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured) ? configured : DEFAULT_OWNER_ADMIN_EMAIL;
}

export function isOwnerAdminEmail(email: string | null | undefined): boolean {
  return Boolean(email) && String(email).trim().toLowerCase() === getOwnerAdminEmail();
}
