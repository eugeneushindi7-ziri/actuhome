import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { OWNER_BADGE_ENDS_AT, SCHEMA_SQL, ensureOwnerPermanentBadge } from "./postgres-db";

type Q = { query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> };

async function setup() {
  const db = await PGlite.create();
  await db.exec(SCHEMA_SQL);
  const client: Q = { query: (sql, params) => db.query(sql, params) };
  await db.query(
    `INSERT INTO users (id, email, full_name, avatar_url, role) VALUES ('u1', 'ActuHome@gmail.com', 'ActuHome', '', 'admin'),
     ('u2', 'vendeur@example.com', 'Vendeur', '', 'agency')`
  );
  for (const [id, owner] of [["a1", "u1"], ["a2", "u2"]]) {
    await db.query(
      `INSERT INTO agencies (id, owner_id, name, slug, logo_url, cover_url, bio, city, neighborhood, whatsapp_number,
                             is_verified, verification_status)
       VALUES ($1, $2, $1, $1, '', '', '', 'Kinshasa', 'Gombe', '243', FALSE, 'rejected')`,
      [id, owner]
    );
  }
  return { db, client };
}

describe("badge permanent du compte propriétaire", { timeout: 60_000 }, () => {
  it("accorde un Badge Bleu sans fin au propriétaire, une seule fois", async () => {
    const { db, client } = await setup();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ensureOwnerPermanentBadge(client as any, "actuhome@gmail.com");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ensureOwnerPermanentBadge(client as any, "actuhome@gmail.com");

    const agency = await db.query<{ is_verified: boolean; verification_status: string }>(
      "SELECT is_verified, verification_status FROM agencies WHERE id = 'a1'"
    );
    expect(agency.rows[0]).toEqual({ is_verified: true, verification_status: "approved" });

    const subs = await db.query<{ plan: string; ends_at: Date; status: string }>("SELECT plan, ends_at, status FROM subscriptions");
    expect(subs.rows).toHaveLength(1);
    expect(subs.rows[0].plan).toBe("badge");
    expect(new Date(subs.rows[0].ends_at).toISOString()).toBe(OWNER_BADGE_ENDS_AT);

    const pays = await db.query<{ amount_cents: number; payment_method: string }>("SELECT amount_cents, payment_method FROM payments");
    expect(pays.rows).toEqual([{ amount_cents: 0, payment_method: "admin_grant" }]);

    const other = await db.query<{ is_verified: boolean }>("SELECT is_verified FROM agencies WHERE id = 'a2'");
    expect(other.rows[0].is_verified).toBe(false);
    await db.close();
  });

  it("rétablit le badge si l'abonnement permanent a été annulé", async () => {
    const { db, client } = await setup();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ensureOwnerPermanentBadge(client as any, "actuhome@gmail.com");
    await db.query("UPDATE subscriptions SET status = 'cancelled'");
    await db.query("UPDATE agencies SET is_verified = FALSE WHERE id = 'a1'");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await ensureOwnerPermanentBadge(client as any, "actuhome@gmail.com");
    const active = await db.query("SELECT 1 FROM subscriptions WHERE status = 'active'");
    expect(active.rows).toHaveLength(1);
    const agency = await db.query<{ is_verified: boolean }>("SELECT is_verified FROM agencies WHERE id = 'a1'");
    expect(agency.rows[0].is_verified).toBe(true);
    await db.close();
  });
});
