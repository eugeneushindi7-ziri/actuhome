import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "crypto";
import { ensurePgReady } from "@/lib/postgres-db";

const CODE_TTL_MS = 10 * 60 * 1000;
const CODE_RESEND_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
let authCodesSchemaPromise: Promise<void> | null = null;

export class AuthCodeRateLimitError extends Error {
  constructor(public readonly retryAfterSeconds: number) {
    super("Un code vient déjà d'être envoyé. Veuillez patienter avant de réessayer.");
  }
}

function getPepper(): string {
  const configured = process.env.ACTUHOME_AUTH_SECRET;
  if (configured && !configured.toLowerCase().includes("changez-ce-secret")) {
    return configured;
  }
  if (process.env.NODE_ENV !== "production") {
    return "actuhome-development-auth-code-pepper";
  }
  throw new Error("ACTUHOME_AUTH_SECRET doit être configuré en production.");
}

function hashSecret(subject: string, purpose: string, secret: string): string {
  return createHmac("sha256", getPepper())
    .update(`${purpose}:${subject}:${secret}`)
    .digest("hex");
}

async function getPool() {
  const pool = await ensurePgReady();
  if (!authCodesSchemaPromise) {
    authCodesSchemaPromise = pool
      .query(`
        CREATE TABLE IF NOT EXISTS auth_codes (
          id TEXT PRIMARY KEY,
          subject TEXT NOT NULL,
          purpose TEXT NOT NULL,
          code_hash TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE INDEX IF NOT EXISTS idx_auth_codes_subject
          ON auth_codes(subject, purpose, created_at DESC);
      `)
      .then(() => undefined);
  }
  await authCodesSchemaPromise;
  return pool;
}

async function storeSecret(
  subject: string,
  purpose: string,
  secret: string,
  ttlMs: number,
  enforceResendLimit: boolean
): Promise<number> {
  const pool = await getPool();
  const now = Date.now();
  if (enforceResendLimit) {
    const previous = await pool.query<{ created_at: Date }>(
      `SELECT created_at FROM auth_codes
       WHERE subject = $1 AND purpose = $2
       ORDER BY created_at DESC LIMIT 1`,
      [subject, purpose]
    );
    const lastSentAt = previous.rows[0]?.created_at
      ? new Date(previous.rows[0].created_at).getTime()
      : 0;
    if (lastSentAt && now - lastSentAt < CODE_RESEND_MS) {
      throw new AuthCodeRateLimitError(
        Math.ceil((CODE_RESEND_MS - (now - lastSentAt)) / 1000)
      );
    }
  }

  await pool.query("DELETE FROM auth_codes WHERE subject = $1 AND purpose = $2", [
    subject,
    purpose,
  ]);
  await pool.query(
    `INSERT INTO auth_codes (id, subject, purpose, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      randomUUID(),
      subject,
      purpose,
      hashSecret(subject, purpose, secret),
      new Date(now + ttlMs).toISOString(),
    ]
  );
  return now;
}

export async function issueAuthCode(
  subject: string,
  purpose: "register" | "password_reset" | "seller_phone"
): Promise<{ code: string; createdAt: number }> {
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const createdAt = await storeSecret(
    subject,
    purpose,
    code,
    CODE_TTL_MS,
    true
  );
  return { code, createdAt };
}

export async function issuePasswordResetToken(
  subject: string
): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await storeSecret(subject, "password_reset_token", token, CODE_TTL_MS, true);
  return token;
}

export async function consumeAuthSecret(
  subject: string,
  purpose:
    | "register"
    | "password_reset"
    | "password_reset_token"
    | "seller_phone",
  secret: string
): Promise<boolean> {
  const pool = await getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query<{
      id: string;
      code_hash: string;
      attempts: number;
      expires_at: Date;
    }>(
      `SELECT id, code_hash, attempts, expires_at
       FROM auth_codes WHERE subject = $1 AND purpose = $2
       ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
      [subject, purpose]
    );
    const record = result.rows[0];
    if (
      !record ||
      Number(record.attempts) >= MAX_CODE_ATTEMPTS ||
      new Date(record.expires_at).getTime() <= Date.now()
    ) {
      if (record) {
        await client.query("DELETE FROM auth_codes WHERE id = $1", [record.id]);
      }
      await client.query("COMMIT");
      return false;
    }

    const expected = Buffer.from(record.code_hash, "hex");
    const actual = Buffer.from(hashSecret(subject, purpose, secret), "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await client.query(
        `UPDATE auth_codes SET attempts = attempts + 1 WHERE id = $1`,
        [record.id]
      );
      await client.query("COMMIT");
      return false;
    }

    await client.query("DELETE FROM auth_codes WHERE id = $1", [record.id]);
    await client.query("COMMIT");
    return true;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deleteAuthSecret(
  subject: string,
  purpose:
    | "register"
    | "password_reset"
    | "password_reset_token"
    | "seller_phone"
): Promise<void> {
  const pool = await getPool();
  await pool.query("DELETE FROM auth_codes WHERE subject = $1 AND purpose = $2", [
    subject,
    purpose,
  ]);
}
