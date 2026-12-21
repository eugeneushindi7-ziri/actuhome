import { ensurePgReady } from "@/lib/postgres-db";
import { getSiteSettings } from "@/lib/admin-repo";
import { isEmailDeliveryConfigured, sendEmail } from "@/lib/auth-delivery";
import { buildWelcomeEmail } from "@/lib/app-emails";

/**
 * Mail de bienvenue envoyé une seule fois par compte, à la fin de l'inscription :
 * - inscription par e-mail : après la validation du code ;
 * - inscription avec Google : après l'onboarding.
 * La table welcome_emails (créée à la première utilisation, aucune autre table modifiée) empêche tout doublon.
 * Les comptes existants ne reçoivent rien : seuls les nouveaux inscrits passent par ces étapes.
 */
const CREATE_SQL = `
  CREATE TABLE IF NOT EXISTS welcome_emails (
    user_id TEXT PRIMARY KEY,
    sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

const globalForWelcome = globalThis as unknown as { __actuhomeWelcomeReady?: Promise<void> };

async function ready() {
  const pool = await ensurePgReady();
  if (!globalForWelcome.__actuhomeWelcomeReady) {
    globalForWelcome.__actuhomeWelcomeReady = pool.query(CREATE_SQL).then(() => undefined);
    globalForWelcome.__actuhomeWelcomeReady.catch(() => {
      globalForWelcome.__actuhomeWelcomeReady = undefined;
    });
  }
  await globalForWelcome.__actuhomeWelcomeReady;
  return pool;
}

export async function sendWelcomeEmailOnce(user: { id: string; email: string; fullName: string; role: string }): Promise<void> {
  if (!isEmailDeliveryConfigured() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(user.email)) return;
  try {
    const pool = await ready();
    const claimed = await pool.query(
      "INSERT INTO welcome_emails (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING RETURNING user_id",
      [user.id]
    );
    if (claimed.rowCount === 0) return; // déjà envoyé
    try {
      const settings = await getSiteSettings();
      const mail = buildWelcomeEmail(user, settings);
      await sendEmail(
        {
          to: user.email,
          subject: mail.subject,
          text: mail.text,
          html: mail.html,
          replyTo: settings.contact.supportEmail || undefined,
        },
        { rawErrors: true }
      );
    } catch (error) {
      // Échec d'envoi : la réservation est annulée pour permettre un nouvel essai.
      await pool.query("DELETE FROM welcome_emails WHERE user_id = $1", [user.id]).catch(() => undefined);
      throw error;
    }
  } catch (error) {
    // Le mail de bienvenue est un confort : il ne bloque jamais l'inscription.
    console.error("Mail de bienvenue non envoyé.", error instanceof Error ? error.message : error);
  }
}
