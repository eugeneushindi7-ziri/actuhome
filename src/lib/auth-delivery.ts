import nodemailer, { type Transporter } from "nodemailer";

export type AuthDeliveryChannel = "email" | "whatsapp";

/** Le fournisseur (SMTP / Resend / Twilio) a refusé l'envoi du code. */
export class AuthDeliveryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuthDeliveryError";
  }
}

function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.AUTH_EMAIL_FROM);
}

export function isAuthDeliveryConfigured(channel: AuthDeliveryChannel): boolean {
  if (channel === "email") {
    return isSmtpConfigured() || isResendConfigured();
  }
  return Boolean(
    process.env.TWILIO_ACCOUNT_SID &&
      process.env.TWILIO_AUTH_TOKEN &&
      (process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_FROM_NUMBER)
  );
}

/**
 * Le code WhatsApp n'est exigé que si un expéditeur Twilio est configuré.
 * Sans Twilio, le numéro est déclaré par l'utilisateur (comme dans
 * l'onboarding Google) et l'identité est contrôlée lors du dossier Badge Bleu.
 */
export function isWhatsAppOtpRequired(): boolean {
  return isAuthDeliveryConfigured("whatsapp");
}

export type OutgoingEmail = {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
  /** Adresse de réponse (support) : améliore la confiance des messageries. */
  replyTo?: string;
};

type EmailProvider = "smtp" | "resend";

/**
 * Fournisseur utilisé. EMAIL_PROVIDER=resend force Resend (recommandé avec un
 * nom de domaine vérifié) ; sinon SMTP s'il est configuré, puis Resend.
 */
function activeProvider(): EmailProvider | null {
  const forced = (process.env.EMAIL_PROVIDER || "").trim().toLowerCase();
  if (forced === "resend" && isResendConfigured()) return "resend";
  if (forced === "smtp" && isSmtpConfigured()) return "smtp";
  if (isSmtpConfigured()) return "smtp";
  if (isResendConfigured()) return "resend";
  return null;
}

function senderAddress(provider: EmailProvider): string {
  const raw =
    provider === "smtp"
      ? process.env.SMTP_FROM || process.env.SMTP_USER || ""
      : process.env.AUTH_EMAIL_FROM || "";
  const match = raw.match(/<([^>]+)>/);
  return (match ? match[1] : raw).trim().toLowerCase();
}

const FREE_MAILBOX_DOMAINS = new Set([
  "gmail.com", "googlemail.com", "yahoo.com", "yahoo.fr", "hotmail.com", "hotmail.fr",
  "outlook.com", "outlook.fr", "live.com", "live.fr", "icloud.com", "aol.com",
]);

export type EmailDeliveryInfo = {
  configured: boolean;
  provider: "gmail" | "smtp" | "resend" | null;
  senderDomain: string;
  /** Adresse gratuite (gmail.com…) : délivrabilité limitée pour les envois groupés. */
  freeMailbox: boolean;
  /** Domaine de test Resend : n'envoie qu'au propriétaire du compte. */
  sandboxDomain: boolean;
};

/** Informations non secrètes sur la configuration d'envoi (pour l'admin). */
export function getEmailDeliveryInfo(): EmailDeliveryInfo {
  const provider = activeProvider();
  if (!provider) return { configured: false, provider: null, senderDomain: "", freeMailbox: false, sandboxDomain: false };
  const domain = senderAddress(provider).split("@")[1] || "";
  const isGmailSmtp = provider === "smtp" && /gmail|google/i.test(process.env.SMTP_HOST || "");
  return {
    configured: true,
    provider: isGmailSmtp ? "gmail" : provider,
    senderDomain: domain,
    freeMailbox: FREE_MAILBOX_DOMAINS.has(domain),
    sandboxDomain: domain === "resend.dev",
  };
}

export function isEmailDeliveryConfigured(): boolean {
  return isSmtpConfigured() || isResendConfigured();
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/**
 * Logos des e-mails : PNG 400 × 88 (affiché en 40 px de haut, net sur les écrans haute densité), adresses absolues et fixes
 * sur le domaine officiel. PNG et non SVG : Gmail et Outlook n'affichent pas les SVG.
 */
export const EMAIL_LOGO_URL = "https://actuhome.com/email/actuhome-logo-v2.png";
/** Version au texte blanc, pour les en-têtes sur fond bleu nuit. */
export const EMAIL_LOGO_DARK_URL = "https://actuhome.com/email/actuhome-logo-v2-fond-sombre.png";

function emailLayout(title: string, body: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:#F8FAFC;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border:1px solid #E2E8F0;border-radius:16px">
<tr><td style="background:#0B1F3A;border-radius:16px 16px 0 0;padding:14px 24px"><img src="${EMAIL_LOGO_DARK_URL}" alt="ActuHome" width="182" height="40" style="display:block;width:182px;height:40px;border:0"></td></tr>
<tr><td style="padding:24px"><h1 style="margin:0 0 12px;font-size:18px">${escapeHtml(title)}</h1>${body}</td></tr>
<tr><td style="padding:0 24px 20px;font-size:12px;color:#64748B">Vous recevez cet e-mail suite à une action sur ActuHome. Si ce n'était pas vous, ignorez-le.</td></tr>
</table></td></tr></table></body></html>`;
}

let smtpTransport: Transporter | null = null;

/** Envoie un e-mail via SMTP (Gmail) ou Resend. `rawErrors` : laisse remonter l’erreur d’origine. */
export async function sendEmail(message: OutgoingEmail, options: { rawErrors?: boolean } = {}): Promise<void> {
  const provider = activeProvider();
  if (provider === "smtp") {
    const port = Number(process.env.SMTP_PORT || 465);
    smtpTransport ??= nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
    const from = process.env.SMTP_FROM || `ActuHome <${process.env.SMTP_USER}>`;
    try {
      const { replyTo, ...rest } = message;
      await smtpTransport.sendMail({ from, ...rest, ...(replyTo ? { replyTo } : {}) });
      return;
    } catch (error) {
      console.error("Le serveur SMTP a refusé l'envoi de l'e-mail.", error instanceof Error ? error.message : error);
      if (options.rawErrors) throw error;
      throw new AuthDeliveryError(
        "Nous n'avons pas pu envoyer l'e-mail de vérification à cette adresse. Vérifiez-la ou réessayez plus tard."
      );
    }
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: process.env.AUTH_EMAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      html: message.html,
      ...(message.headers ? { headers: message.headers } : {}),
      ...(message.replyTo ? { reply_to: message.replyTo } : {}),
    }),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error(`Resend a refusé l'envoi de l'e-mail (HTTP ${response.status}).`, detail.slice(0, 500));
    if (options.rawErrors) throw new Error(`Resend HTTP ${response.status}`);
    throw new AuthDeliveryError(
      "Nous n'avons pas pu envoyer l'e-mail de vérification à cette adresse. Vérifiez-la ou réessayez plus tard."
    );
  }
}

export async function deliverPasswordResetLink(
  destination: string,
  link: string
): Promise<{ developmentLink?: string }> {
  if (!isAuthDeliveryConfigured("email")) {
    if (process.env.NODE_ENV === "development") {
      return { developmentLink: link };
    }
    throw new Error("L'envoi d'e-mail n'est pas configuré.");
  }
  await sendEmail({
    to: destination,
    subject: "Réinitialisez votre mot de passe ActuHome",
    text: `Pour définir un nouveau mot de passe, ouvrez ce lien (valable 10 minutes) : ${link}`,
    html: emailLayout(
      "Réinitialisez votre mot de passe",
      `<p style="margin:0 0 20px;font-size:14px;line-height:1.5">Cliquez sur le bouton ci-dessous pour choisir un nouveau mot de passe. Le lien est valable 10 minutes.</p>
<p style="margin:0 0 20px"><a href="${escapeHtml(link)}" style="display:inline-block;background:#1E3A5F;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:10px">Choisir un nouveau mot de passe</a></p>
<p style="margin:0;font-size:12px;color:#64748B;word-break:break-all">${escapeHtml(link)}</p>`
    ),
  });
  return {};
}

export async function deliverAuthCode(
  channel: AuthDeliveryChannel,
  destination: string,
  code: string
): Promise<{ developmentCode?: string }> {
  if (!isAuthDeliveryConfigured(channel)) {
    if (process.env.NODE_ENV === "development") {
      return { developmentCode: code };
    }
    throw new Error(
      channel === "email"
        ? "L'envoi d'e-mail n'est pas configuré."
        : "L'envoi WhatsApp n'est pas configuré. Renseignez les paramètres Twilio."
    );
  }

  if (channel === "email") {
    await sendEmail({
      to: destination,
      subject: `${code} est votre code ActuHome`,
      text: `Votre code ActuHome est ${code}. Il expire dans 10 minutes.`,
      html: emailLayout(
        "Votre code de vérification",
        `<p style="margin:0 0 16px;font-size:14px;line-height:1.5">Saisissez ce code sur ActuHome pour confirmer votre adresse e-mail :</p>
<p style="margin:0 0 16px;font-size:32px;font-weight:bold;letter-spacing:8px;color:#1E3A5F">${escapeHtml(code)}</p>
<p style="margin:0;font-size:13px;color:#64748B">Ce code expire dans 10 minutes. Ne le communiquez à personne.</p>`
      ),
    });
    return {};
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID!;
  const authToken = process.env.TWILIO_AUTH_TOKEN!;
  const sender =
    process.env.TWILIO_WHATSAPP_FROM || process.env.TWILIO_FROM_NUMBER!;
  const from = sender.startsWith("whatsapp:") ? sender : `whatsapp:${sender}`;
  const to = `whatsapp:+${destination.replace(/\D/g, "")}`;
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        From: from,
        To: to,
        Body: `Votre code ActuHome est ${code}. Il expire dans 10 minutes.`,
      }),
    }
  );
  if (!response.ok) {
    throw new Error("L'envoi du message WhatsApp a échoué. Veuillez réessayer.");
  }
  return {};
}

const RECEIPT_OFFER_LABELS: Record<string, string> = {
  badge_blue: "Badge Bleu (30 jours)",
  premium: "Abonnement Premium (30 jours)",
  boost_3d: "Boost d'annonce · 3 jours",
  boost_7d: "Boost d'annonce · 7 jours",
  boost_14d: "Boost d'annonce · 14 jours",
};

/** Reçu envoyé à l'acheteur dès qu'un paiement est confirmé par Getapay. */
export async function deliverPurchaseReceipt(params: {
  to: string;
  fullName: string;
  offerCode: string;
  amountMinor: number;
  currency: string;
  reference: string;
  paymentMethod: string;
  paidAt: Date;
  endsAt?: Date | null;
  propertyTitle?: string | null;
}): Promise<void> {
  if (!isSmtpConfigured() && !isResendConfigured()) return;
  const offer = RECEIPT_OFFER_LABELS[params.offerCode] ?? params.offerCode;
  const amount =
    params.currency === "CDF"
      ? `${new Intl.NumberFormat("fr-FR").format(Math.round(params.amountMinor / 100))} FC`
      : `${(params.amountMinor / 100).toFixed(2).replace(".", ",")} $`;
  const dateFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Kinshasa" });
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://actuhome.com").replace(/\/$/, "");
  const method = params.paymentMethod === "card" ? "Carte bancaire" : "Mobile Money";
  const rows: Array<[string, string]> = [
    ["Offre", offer],
    ...(params.propertyTitle ? ([["Annonce", params.propertyTitle]] as Array<[string, string]>) : []),
    ["Montant payé", amount],
    ["Moyen de paiement", method],
    ["Date", dateFormat.format(params.paidAt)],
    ...(params.endsAt ? ([["Valable jusqu'au", dateFormat.format(params.endsAt)]] as Array<[string, string]>) : []),
    ["Référence", params.reference],
  ];
  const table = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:8px 0;color:#64748B;font-size:13px">${escapeHtml(label)}</td><td style="padding:8px 0;text-align:right;font-size:13px;font-weight:bold">${escapeHtml(value)}</td></tr>`
    )
    .join("");
  try {
    await sendEmail({
      to: params.to,
      subject: `Reçu ActuHome · ${offer}`,
      text: [
        `Bonjour ${params.fullName},`,
        "",
        "Merci pour votre achat sur ActuHome. Votre paiement est confirmé et votre offre est active.",
        "",
        ...rows.map(([label, value]) => `${label} : ${value}`),
        "",
        `Votre espace vendeur : ${appUrl}/vendeur`,
      ].join("\n"),
      html: emailLayout(
        "Paiement confirmé",
        `<p style="margin:0 0 16px;font-size:14px;line-height:22px">Bonjour ${escapeHtml(params.fullName)},<br>merci pour votre achat. Votre paiement est confirmé et votre offre est <strong>active</strong>.</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #E2E8F0;border-bottom:1px solid #E2E8F0;margin:0 0 20px">${table}</table>
<a href="${appUrl}/vendeur" style="display:inline-block;background:#1E3A5F;color:#ffffff;text-decoration:none;font-weight:bold;font-size:14px;padding:12px 20px;border-radius:12px">Ouvrir mon espace vendeur</a>`
      ),
    });
  } catch (error) {
    // Le reçu est un confort : son échec ne doit jamais annuler l'activation de l'offre.
    console.error("Envoi du reçu d'achat impossible.", error instanceof Error ? error.message : error);
  }
}
