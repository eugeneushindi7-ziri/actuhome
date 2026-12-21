import crypto from "crypto";
import { NextResponse } from "next/server";
import { pgRepo } from "@/lib/postgres-db";
import { releaseExpiredSuspensions } from "@/lib/admin-repo";
import { sendAccountNotice } from "@/lib/app-emails";

export const dynamic = "force-dynamic";

function safeEqual(supplied: string, expected: string): boolean {
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

/**
 * Accepte le secret de Vercel Cron (CRON_SECRET, envoyé automatiquement en
 * `Authorization: Bearer ...`) ou MONETIZATION_CRON_SECRET pour un
 * planificateur externe.
 */
function isAuthorized(req: Request): boolean {
  const authorization = req.headers.get("authorization") || "";
  if (!authorization.startsWith("Bearer ")) return false;
  const supplied = authorization.slice(7);
  return [process.env.CRON_SECRET, process.env.MONETIZATION_CRON_SECRET]
    .map((secret) => secret?.trim())
    .some((secret) => Boolean(secret) && safeEqual(supplied, secret!));
}

async function run(req: Request) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ error: "Exécution non autorisée." }, { status: 401 });
  }
  try {
    await pgRepo.expireMonetization();
    // Suspensions arrivées à échéance : comptes réactivés et prévenus par e-mail.
    const released = await releaseExpiredSuspensions();
    for (const user of released) {
      await sendAccountNotice({ email: user.email, fullName: user.fullName }, { kind: "reactivated" });
    }
    return NextResponse.json({ expired: true, reactivated: released.length });
  } catch (error) {
    console.error("Échec du traitement des expirations de monétisation.", error);
    return NextResponse.json({ error: "Échec de la tâche d’expiration." }, { status: 500 });
  }
}

export const GET = run;
export const POST = run;
