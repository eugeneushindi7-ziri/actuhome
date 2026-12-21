import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { pgRepo } from "@/lib/postgres-db";
import { UserProfile } from "@/types/actuhome";

const SESSION_COOKIE_NAME = "actuhome_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 jours
const SESSION_TTL_SHORT_MS = 1000 * 60 * 60 * 8;

const LOGIN_LOCK_MINUTES = 5;

function loginLimitFor(key: string): number {
  return key.startsWith("ip:") ? 20 : 5;
}

export async function checkLoginRateLimit(identifier: string): Promise<{
  allowed: boolean;
  waitSec?: number;
}> {
  const key = identifier.trim().toLowerCase();
  const lockedUntil = await pgRepo.getLoginLock(key);
  if (lockedUntil > Date.now()) {
    return { allowed: false, waitSec: Math.ceil((lockedUntil - Date.now()) / 1000) };
  }
  return { allowed: true };
}

export async function recordFailedLogin(identifier: string): Promise<void> {
  const key = identifier.trim().toLowerCase();
  await pgRepo.recordLoginFailure(key, loginLimitFor(key), LOGIN_LOCK_MINUTES);
}

export async function clearFailedLogins(identifier: string): Promise<void> {
  await pgRepo.clearLoginFailures(identifier.trim().toLowerCase());
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function sanitizeUser(user: UserProfile): UserProfile {
  const { passwordHash: _omit, ...safe } = user;
  void _omit;
  return { ...safe, hasPassword: safe.hasPassword ?? Boolean(user.passwordHash) };
}

function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

const APP_HANDOFF_TTL_MS = 1000 * 60 * 3;

/**
 * Connexion Google depuis l'application Android : Google refuse les WebView, la connexion se fait
 * donc dans un onglet Chrome. On y crée un code à usage unique (3 min) que l'application échange
 * ensuite contre une vraie session dans sa propre WebView (voir consumeAppHandoffCode).
 */
export async function createAppHandoffCode(userId: string): Promise<string> {
  const rawCode = crypto.randomBytes(32).toString("base64url");
  await pgRepo.createSession({
    userId,
    tokenHash: hashToken(rawCode),
    authProvider: "google",
    userAgent: "Connexion Google en cours (en attente)",
    expiresAt: new Date(Date.now() + APP_HANDOFF_TTL_MS).toISOString(),
  });
  return rawCode;
}

/** Valide puis supprime le code : il ne peut servir qu'une fois. Renvoie l'utilisateur concerné. */
export async function consumeAppHandoffCode(rawCode: string): Promise<string | null> {
  if (!rawCode || rawCode.length > 128) return null;
  const tokenHash = hashToken(rawCode);
  const userId = await pgRepo.findValidSessionUserId(tokenHash);
  await pgRepo.deleteSessionByTokenHash(tokenHash);
  return userId;
}

export async function createSessionForUser(
  userId: string,
  authProvider: "email" | "google",
  rememberMe = true
) {
  const rawToken = crypto.randomBytes(32).toString("base64url");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(
    Date.now() + (rememberMe ? SESSION_TTL_MS : SESSION_TTL_SHORT_MS)
  ).toISOString();

  let userAgent = "Navigateur web";
  try {
    const hdrs = await headers();
    const ua = hdrs.get("user-agent") || "";
    if (ua) userAgent = ua.slice(0, 120);
  } catch {
    // ignore outside request scope
  }

  await pgRepo.createSession({
    userId,
    tokenHash,
    authProvider,
    userAgent,
    expiresAt,
  });
  await pgRepo.touchLastLogin(userId);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    ...(rememberMe ? { maxAge: Math.floor(SESSION_TTL_MS / 1000) } : {}),
  });
}

export function isSameOriginRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") return false;
  const origin = req.headers.get("origin");
  return !origin || origin === new URL(req.url).origin;
}

export function getSafeRedirectPath(value: string | null | undefined): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return null;
  if (
    value.includes("\\") ||
    value.startsWith("/connexion") ||
    value === "/login" ||
    value.startsWith("/login?")
  ) {
    return null;
  }
  return value;
}

export async function getSessionContext(): Promise<{
  userId: string;
  tokenHash: string;
} | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;
  const tokenHash = hashToken(rawToken);
  const userId = await pgRepo.findValidSessionUserId(tokenHash);
  if (!userId) return null;
  return { userId, tokenHash };
}

export async function getSessionUserId(): Promise<string | null> {
  const ctx = await getSessionContext();
  return ctx?.userId ?? null;
}

export async function getSessionUser(): Promise<UserProfile | null> {
  const userId = await getSessionUserId();
  return userId ? pgRepo.findUserById(userId) : null;
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await pgRepo.deleteSessionByTokenHash(hashToken(rawToken));
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export function isDirectGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
}

/**
 * Vérifie qu'un compte peut se connecter : suspension décidée par l'administrateur
 * (temporaire) ou compte professionnel suspendu. Une suspension échue est levée ici.
 */
export async function checkAccountAccess(
  user: UserProfile
): Promise<{ ok: true } | { ok: false; message: string }> {
  const { getSiteSettings, unsuspendUser } = await import("@/lib/admin-repo");
  const support = (await getSiteSettings()).contact.supportEmail;
  const contact = support ? ` Contactez notre assistance : ${support}.` : "";
  if (user.suspendedUntil) {
    const until = new Date(user.suspendedUntil);
    if (until.getTime() > Date.now()) {
      const date = new Intl.DateTimeFormat("fr-FR", {
        dateStyle: "long",
        timeStyle: "short",
        timeZone: "Africa/Kinshasa",
      }).format(until);
      return {
        ok: false,
        message: `Votre compte est suspendu jusqu'au ${date}.${user.suspensionReason ? ` Motif : ${user.suspensionReason}.` : ""}${contact}`,
      };
    }
    await unsuspendUser(user.id);
  }
  const agency = await pgRepo.findAgencyByOwnerId(user.id);
  if (agency?.isSuspended) {
    return { ok: false, message: `Ce compte professionnel est suspendu.${contact}` };
  }
  return { ok: true };
}
