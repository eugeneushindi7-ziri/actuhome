import crypto from "crypto";

function safeEqual(supplied: string, expected: string): boolean {
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/** Tâches planifiées : secret de Vercel Cron (CRON_SECRET, envoyé en « Authorization: Bearer … »). */
export function isCronAuthorized(req: Request): boolean {
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;
  const supplied = authorization.slice(7);
  const secret = process.env.CRON_SECRET?.trim();
  return Boolean(secret) && safeEqual(supplied, secret!);
}
