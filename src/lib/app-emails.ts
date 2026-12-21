import crypto from "crypto";
import { EMAIL_LOGO_URL, escapeHtml, isEmailDeliveryConfigured, sendEmail } from "@/lib/auth-delivery";
import { getSiteSettings } from "@/lib/admin-repo";
import type { SiteSettings } from "@/lib/site-settings";

/* ------------------------------------------------------------------ */
/* Outils                                                              */
/* ------------------------------------------------------------------ */

export function getAppUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://actuhome.com").replace(/\/$/, "");
}

/** Lien absolu : les liens internes (/tarifs) sont complétés avec l'adresse du site. */
export function absoluteUrl(link: string): string {
  if (!link) return getAppUrl();
  return link.startsWith("/") ? `${getAppUrl()}${link}` : link;
}

function unsubscribeSecret(): string {
  const configured = process.env.ACTUHOME_AUTH_SECRET;
  if (configured && !configured.toLowerCase().includes("changez-ce-secret")) return configured;
  if (process.env.NODE_ENV !== "production") return "actuhome-development-unsubscribe";
  throw new Error("ACTUHOME_AUTH_SECRET doit être configuré en production.");
}

export function createUnsubscribeToken(userId: string): string {
  return crypto.createHmac("sha256", unsubscribeSecret()).update(`unsubscribe:${userId}`).digest("base64url");
}

export function verifyUnsubscribeToken(userId: string, token: string): boolean {
  if (!userId || !token) return false;
  const expected = Buffer.from(createUnsubscribeToken(userId));
  const supplied = Buffer.from(token);
  return expected.length === supplied.length && crypto.timingSafeEqual(expected, supplied);
}

export function getUnsubscribeUrl(userId: string): string {
  return `${getAppUrl()}/desabonnement?u=${encodeURIComponent(userId)}&t=${createUnsubscribeToken(userId)}`;
}

/** Adresse utilisée par le désabonnement « en un clic » des messageries (POST). */
export function getOneClickUnsubscribeUrl(userId: string): string {
  return `${getAppUrl()}/api/unsubscribe?u=${encodeURIComponent(userId)}&t=${createUnsubscribeToken(userId)}`;
}

function firstName(fullName: string): string {
  return (fullName || "").trim().split(/\s+/)[0] || "";
}

/** Remplace {prenom} et {nom} dans un texte. */
export function personalize(text: string, fullName: string): string {
  const prenom = firstName(fullName) || "cher utilisateur";
  return text.replace(/\{prenom\}/gi, prenom).replace(/\{nom\}/gi, (fullName || "").trim() || prenom);
}

/** Texte saisi par l'administration → paragraphes HTML sûrs ; **gras** et liens https reconnus. */
export function richTextToHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((paragraph) => {
      let html = escapeHtml(paragraph).replace(/\n/g, "<br>");
      html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
      html = html.replace(
        /(https:\/\/[^\s<]+)/g,
        '<a href="$1" style="color:#1E3A5F;font-weight:bold">$1</a>'
      );
      return `<p style="margin:0 0 14px;font-size:15px;line-height:24px;color:#334155">${html}</p>`;
    })
    .join("");
}

/* ------------------------------------------------------------------ */
/* Gabarit commun                                                      */
/* ------------------------------------------------------------------ */

export interface BrandedEmailOptions {
  preheader?: string;
  tag?: string;
  title: string;
  /** HTML déjà sûr. */
  bodyHtml: string;
  imageUrl?: string;
  promo?: { code: string; detail?: string };
  cta?: { label: string; url: string };
  rows?: Array<[string, string]>;
  /** HTML ajouté après le bouton (signature, liens). */
  afterHtml?: string;
  /** Mention en bas de l'e-mail. */
  reason: string;
  unsubscribeUrl?: string;
  settings: SiteSettings;
}

export function renderBrandedEmail(o: BrandedEmailOptions): string {
  const appUrl = getAppUrl();
  const c = o.settings.contact;
  const socials = [
    c.facebookUrl && ["Facebook", c.facebookUrl],
    c.instagramUrl && ["Instagram", c.instagramUrl],
    c.tiktokUrl && ["TikTok", c.tiktokUrl],
  ].filter(Boolean) as Array<[string, string]>;
  const rowsHtml = o.rows?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;border-top:1px solid #E2E8F0">${o.rows
        .map(
          ([label, value]) =>
            `<tr><td style="padding:10px 0;border-bottom:1px solid #E2E8F0;color:#64748B;font-size:13px">${escapeHtml(label)}</td><td style="padding:10px 0;border-bottom:1px solid #E2E8F0;text-align:right;font-size:13px;font-weight:bold;color:#0F172A">${escapeHtml(value)}</td></tr>`
        )
        .join("")}</table>`
    : "";
  const promoHtml = o.promo?.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px"><tr><td align="center" style="border:2px dashed #C5A059;border-radius:14px;background:#FFFBF2;padding:16px">
<div style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#9A7A3A;font-weight:bold">Votre code</div>
<div style="font-size:26px;letter-spacing:3px;font-weight:bold;color:#0F1E3A;margin-top:4px;font-family:Consolas,Menlo,monospace">${escapeHtml(o.promo.code)}</div>
${o.promo.detail ? `<div style="font-size:13px;color:#4A5568;margin-top:6px">${escapeHtml(o.promo.detail)}</div>` : ""}
</td></tr></table>`
    : "";
  const ctaHtml = o.cta?.label
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 6px"><tr><td style="border-radius:12px;background:#1E3A5F">
<a href="${escapeHtml(absoluteUrl(o.cta.url))}" style="display:inline-block;padding:14px 26px;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:12px">${escapeHtml(o.cta.label)} &rarr;</a>
</td></tr></table>`
    : "";
  const imageHtml = o.imageUrl
    ? `<tr><td style="padding:0"><img src="${escapeHtml(o.imageUrl)}" alt="" width="560" style="display:block;width:100%;max-width:560px;height:auto;border:0"></td></tr>`
    : "";
  const contactLine = [
    c.supportEmail && `<a href="mailto:${escapeHtml(c.supportEmail)}" style="color:#64748B">${escapeHtml(c.supportEmail)}</a>`,
    c.supportWhatsapp && `<a href="https://wa.me/${escapeHtml(c.supportWhatsapp)}" style="color:#64748B">WhatsApp +${escapeHtml(c.supportWhatsapp)}</a>`,
  ]
    .filter(Boolean)
    .join(" &middot; ");

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(o.title)}</title></head>
<body style="margin:0;padding:0;background:#F1F5F9;font-family:Arial,Helvetica,sans-serif;color:#0F172A">
${o.preheader ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent">${escapeHtml(o.preheader)}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>` : ""}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F5F9;padding:24px 10px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:0 4px 14px"><a href="${appUrl}" style="text-decoration:none"><img src="${EMAIL_LOGO_URL}" alt="ActuHome" width="200" height="44" style="display:block;width:200px;height:44px;border:0"></a></td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;border:1px solid #E2E8F0">
<tr><td style="height:6px;background:#1E3A5F;background-image:linear-gradient(90deg,#0F1E3A,#1E3A5F,#C5A059)"></td></tr>
${imageHtml}
<tr><td style="padding:30px 30px 26px">
${o.tag ? `<div style="display:inline-block;margin:0 0 12px;padding:5px 11px;border-radius:999px;background:#FFF7E6;color:#9A6B12;font-size:11px;font-weight:bold;letter-spacing:1px;text-transform:uppercase">${escapeHtml(o.tag)}</div>` : ""}
<h1 style="margin:0 0 16px;font-size:24px;line-height:31px;color:#0F1E3A">${escapeHtml(o.title)}</h1>
${o.bodyHtml}
${rowsHtml}
${promoHtml}
${ctaHtml}
${o.afterHtml ?? ""}
</td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="padding:20px 14px;text-align:center;font-size:12px;line-height:19px;color:#64748B">
${socials.length ? `<div style="margin-bottom:8px">${socials.map(([name, url]) => `<a href="${escapeHtml(url)}" style="color:#1E3A5F;font-weight:bold;text-decoration:none;margin:0 6px">${name}</a>`).join("")}</div>` : ""}
${contactLine ? `<div style="margin-bottom:8px">${contactLine}</div>` : ""}
<div>${escapeHtml(o.reason)}</div>
${o.unsubscribeUrl ? `<div style="margin-top:8px"><a href="${escapeHtml(o.unsubscribeUrl)}" style="color:#64748B;text-decoration:underline">Se désabonner des actualités ActuHome</a></div>` : ""}
<div style="margin-top:8px">ActuHome &middot; Immobilier en RD Congo</div>
</td></tr></table>
</td></tr></table>
</body></html>`;
}

function toText(o: { title: string; lines: string[]; cta?: { label: string; url: string }; footer: string }): string {
  return [
    o.title,
    "",
    ...o.lines,
    ...(o.cta?.label ? ["", `${o.cta.label} : ${absoluteUrl(o.cta.url)}`] : []),
    "",
    "—",
    o.footer,
  ].join("\n");
}

/* ------------------------------------------------------------------ */
/* Notifications liées aux actions de l'administrateur                 */
/* ------------------------------------------------------------------ */

const dateFr = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Kinshasa" });
export const formatDateFr = (date: Date | string) => dateFr.format(new Date(date));

export type AccountNotice =
  | { kind: "suspended"; until: Date; reason: string }
  | { kind: "reactivated" }
  | { kind: "deleted"; reason: string }
  | { kind: "badge_granted"; plan: "badge" | "premium"; until: Date }
  | { kind: "badge_revoked"; plan: "badge" | "premium" | "all"; reason: string }
  | { kind: "boost_granted"; propertyTitle: string; until: Date }
  | { kind: "boost_revoked"; propertyTitle: string }
  | { kind: "message"; subject: string; body: string };

const ACCOUNT_REASON = "Vous recevez cet e-mail car il concerne votre compte ActuHome.";

function buildNotice(notice: AccountNotice, fullName: string) {
  const hello = `Bonjour ${firstName(fullName) || ""},`.replace(" ,", ",");
  const planName = (plan: string) => (plan === "premium" ? "Premium (Badge Bleu inclus)" : plan === "all" ? "Badge Bleu / Premium" : "Badge Bleu");
  switch (notice.kind) {
    case "suspended":
      return {
        subject: "Votre compte ActuHome est temporairement suspendu",
        tag: "Compte",
        title: "Votre compte est suspendu",
        lines: [
          hello,
          "Votre compte ActuHome a été suspendu par notre équipe de modération. Pendant cette période, vous ne pouvez plus vous connecter et vos annonces ne sont plus visibles.",
        ],
        rows: [
          ["Fin de la suspension", formatDateFr(notice.until)],
          ...(notice.reason ? ([["Motif", notice.reason]] as Array<[string, string]>) : []),
        ] as Array<[string, string]>,
        extra: "Si vous pensez qu'il s'agit d'une erreur, répondez à cet e-mail ou contactez notre support.",
      };
    case "reactivated":
      return {
        subject: "Votre compte ActuHome est réactivé",
        tag: "Compte",
        title: "Bon retour sur ActuHome",
        lines: [hello, "Votre compte est de nouveau actif : vous pouvez vous connecter, et vos annonces sont à nouveau visibles."],
        rows: [] as Array<[string, string]>,
        cta: { label: "Me connecter", url: "/login" },
      };
    case "deleted":
      return {
        subject: "Votre compte ActuHome a été supprimé",
        tag: "Compte",
        title: "Votre compte a été supprimé",
        lines: [
          hello,
          "Votre compte ActuHome ainsi que vos annonces et vos médias ont été supprimés par notre équipe.",
        ],
        rows: (notice.reason ? [["Motif", notice.reason]] : []) as Array<[string, string]>,
        extra: "Pour toute question, contactez notre support.",
      };
    case "badge_granted":
      return {
        subject: `${planName(notice.plan)} offert par ActuHome`,
        tag: "Cadeau",
        title: `Votre ${notice.plan === "premium" ? "abonnement Premium" : "Badge Bleu"} est activé`,
        lines: [
          hello,
          `Bonne nouvelle : l'équipe ActuHome vous offre ${notice.plan === "premium" ? "l'abonnement Premium" : "le Badge Bleu"}. Il est actif dès maintenant et s'affiche sur votre profil, vos annonces et vos Stories.`,
        ],
        rows: [
          ["Offre", planName(notice.plan)],
          ["Prix", "Offert"],
          ["Valable jusqu'au", formatDateFr(notice.until)],
        ] as Array<[string, string]>,
        cta: { label: "Voir mon espace vendeur", url: "/vendeur" },
      };
    case "badge_revoked":
      return {
        subject: `${planName(notice.plan)} retiré de votre compte`,
        tag: "Compte",
        title: `${planName(notice.plan)} retiré`,
        lines: [hello, `Le ${planName(notice.plan)} a été retiré de votre compte par notre équipe.`],
        rows: (notice.reason ? [["Motif", notice.reason]] : []) as Array<[string, string]>,
        cta: { label: "Voir les offres", url: "/tarifs" },
      };
    case "boost_granted":
      return {
        subject: "Votre annonce est boostée gratuitement",
        tag: "Cadeau",
        title: "Votre annonce est mise en avant",
        lines: [hello, "L'équipe ActuHome vous offre un boost : votre annonce apparaît en position sponsorisée auprès des visiteurs."],
        rows: [
          ["Annonce", notice.propertyTitle],
          ["Prix", "Offert"],
          ["Mise en avant jusqu'au", formatDateFr(notice.until)],
        ] as Array<[string, string]>,
        cta: { label: "Voir mes annonces", url: "/vendeur?tab=listings" },
      };
    case "boost_revoked":
      return {
        subject: "Fin de la mise en avant de votre annonce",
        tag: "Annonce",
        title: "Mise en avant arrêtée",
        lines: [hello, "La mise en avant de votre annonce a été arrêtée par notre équipe."],
        rows: [["Annonce", notice.propertyTitle]] as Array<[string, string]>,
        cta: { label: "Booster à nouveau", url: "/tarifs" },
      };
    case "message":
      return {
        subject: notice.subject,
        tag: "Message de l'équipe",
        title: notice.subject,
        lines: [hello, notice.body],
        rows: [] as Array<[string, string]>,
      };
  }
}

/**
 * Envoie la notification correspondant à une action de l'administrateur.
 * Retourne false si l'envoi a échoué (l'action elle-même reste effectuée).
 */
export async function sendAccountNotice(
  to: { email: string; fullName: string },
  notice: AccountNotice
): Promise<boolean> {
  if (!isEmailDeliveryConfigured()) return false;
  const settings = await getSiteSettings();
  const n = buildNotice(notice, to.fullName);
  const extra = "extra" in n && n.extra ? n.extra : "";
  const cta = "cta" in n ? n.cta : undefined;
  const bodyHtml = n.lines.map((line) => richTextToHtml(line)).join("") + (extra ? richTextToHtml(extra) : "");
  try {
    await sendEmail(
      {
        to: to.email,
        subject: n.subject,
        replyTo: settings.contact.supportEmail || undefined,
        text: toText({
          title: n.title,
          lines: [...n.lines, ...n.rows.map(([k, v]) => `${k} : ${v}`), ...(extra ? [extra] : [])],
          cta,
          footer: ACCOUNT_REASON,
        }),
        html: renderBrandedEmail({
          preheader: n.lines[1]?.slice(0, 110),
          tag: n.tag,
          title: n.title,
          bodyHtml,
          rows: n.rows,
          cta,
          reason: ACCOUNT_REASON,
          settings,
        }),
      },
      { rawErrors: true }
    );
    return true;
  } catch (error) {
    console.error("Notification de compte non envoyée.", error instanceof Error ? error.message : error);
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Campagnes marketing                                                 */
/* ------------------------------------------------------------------ */

export interface MarketingContent {
  subject: string;
  preheader: string;
  kindLabel: string;
  headline: string;
  body: string;
  imageUrl: string;
  ctaLabel: string;
  ctaUrl: string;
  promoCode: string;
  promoDetail: string;
}

const MARKETING_REASON =
  "Vous recevez cet e-mail car vous avez un compte ActuHome et acceptez nos actualités.";

export function renderMarketingEmail(
  content: MarketingContent,
  recipient: { userId: string; fullName: string },
  settings: SiteSettings
) {
  const unsubscribeUrl = getUnsubscribeUrl(recipient.userId);
  const subject = personalize(content.subject, recipient.fullName);
  const headline = personalize(content.headline, recipient.fullName);
  const body = personalize(content.body, recipient.fullName);
  const cta = content.ctaLabel ? { label: content.ctaLabel, url: content.ctaUrl || "/" } : undefined;
  return {
    subject,
    unsubscribeUrl,
    html: renderBrandedEmail({
      preheader: personalize(content.preheader, recipient.fullName),
      tag: content.kindLabel,
      title: headline,
      bodyHtml: richTextToHtml(body),
      imageUrl: content.imageUrl || undefined,
      promo: content.promoCode ? { code: content.promoCode, detail: content.promoDetail } : undefined,
      cta,
      reason: MARKETING_REASON,
      unsubscribeUrl,
      settings,
    }),
    text: toText({
      title: headline,
      lines: [
        body,
        ...(content.promoCode ? ["", `Votre code : ${content.promoCode}${content.promoDetail ? ` (${content.promoDetail})` : ""}`] : []),
      ],
      cta,
      footer: `${MARKETING_REASON}\nSe désabonner : ${unsubscribeUrl}`,
    }),
  };
}

export async function sendMarketingEmail(
  to: { userId: string; email: string; fullName: string },
  content: MarketingContent,
  settings: SiteSettings
): Promise<void> {
  const rendered = renderMarketingEmail(content, to, settings);
  await sendEmail(
    {
      to: to.email,
      subject: rendered.subject,
      replyTo: settings.contact.supportEmail || undefined,
      text: rendered.text,
      html: rendered.html,
      headers: {
        "List-Unsubscribe": `<${getOneClickUnsubscribeUrl(to.userId)}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
    },
    { rawErrors: true }
  );
}

/* ------------------------------------------------------------------ */
/* E-mail de bienvenue (fin d'inscription)                             */
/* ------------------------------------------------------------------ */

const WELCOME_REASON = "Vous recevez cet e-mail car vous venez de créer votre compte ActuHome.";

type WelcomeStep = { title: string; text: string };

/** Contenu du mail de bienvenue, adapté au profil (chercheur de logement ou annonceur). */
export function buildWelcomeEmail(user: { fullName: string; role: string }, settings: SiteSettings) {
  const prenom = firstName(user.fullName);
  const seller = user.role === "seller" || user.role === "agency";
  const hello = prenom ? `Bonjour ${prenom},` : "Bonjour,";

  const intro = seller
    ? "Votre compte ActuHome est activé et votre espace vendeur est prêt. ActuHome met vos biens en avant auprès des personnes qui cherchent à louer ou à acheter en RDC, avec un contact direct sur WhatsApp."
    : "Votre compte ActuHome est activé. Vous avez désormais accès aux annonces de maisons, appartements, studios, bureaux et parcelles à louer ou à vendre en RDC, publiées par des agences et des particuliers.";

  const steps: WelcomeStep[] = seller
    ? [
        { title: "Complétez votre profil", text: "Ajoutez votre logo, une présentation et vos zones d'activité : un profil complet inspire confiance." },
        { title: "Publiez votre première annonce", text: "La publication est gratuite. Ajoutez de vraies photos, le prix, le quartier et une description détaillée." },
        { title: "Répondez vite sur WhatsApp", text: "Les visiteurs vous écrivent directement depuis vos annonces. Une réponse rapide fait la différence." },
      ]
    : [
        { title: "Recherchez", text: "Filtrez par ville, quartier, type de bien et budget, ou explorez la carte." },
        { title: "Enregistrez vos favoris", text: "Gardez les biens qui vous intéressent et comparez-les en un coup d'œil." },
        { title: "Contactez directement", text: "Écrivez à l'annonceur sur WhatsApp depuis l'annonce, sans intermédiaire." },
      ];

  const tip = seller
    ? "Conseil : publiez plusieurs photos nettes et une description précise, vos annonces seront plus claires et plus rassurantes pour les visiteurs. Le Badge Bleu signale ensuite un compte professionnel vérifié."
    : "Conseil de sécurité : ne versez jamais d'argent avant d'avoir visité le bien et vérifié les documents et l'identité de votre interlocuteur.";

  const cta = seller
    ? { label: "Publier ma première annonce", url: "/publier" }
    : { label: "Découvrir les annonces", url: "/" };

  const stepsHtml = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 20px">${steps
    .map(
      (s, i) => `<tr>
<td valign="top" style="width:40px;padding:0 0 14px"><div style="width:30px;height:30px;border-radius:999px;background:#1E3A5F;color:#ffffff;font-size:14px;font-weight:bold;line-height:30px;text-align:center">${i + 1}</div></td>
<td valign="top" style="padding:3px 0 14px"><div style="font-size:15px;font-weight:bold;color:#0F1E3A">${escapeHtml(s.title)}</div><div style="font-size:14px;line-height:21px;color:#475569;margin-top:2px">${escapeHtml(s.text)}</div></td>
</tr>`
    )
    .join("")}</table>`;

  const appUrl = getAppUrl();
  const bodyHtml = [
    `<p style="margin:0 0 14px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(hello)}</p>`,
    `<p style="margin:0 0 18px;font-size:15px;line-height:24px;color:#334155">${escapeHtml(intro)}</p>`,
    `<div style="font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:#9A7A3A;margin:0 0 12px">Pour bien démarrer</div>`,
    stepsHtml,
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px"><tr><td style="background:#F8FAFC;border-left:4px solid #C5A059;border-radius:8px;padding:12px 14px;font-size:13px;line-height:20px;color:#475569">${escapeHtml(tip)}</td></tr></table>`,
  ].join("");

  const after = `<p style="margin:18px 0 0;font-size:13px;line-height:20px;color:#64748B">Sur Android, installez aussi l'application ActuHome : <a href="${appUrl}/application" style="color:#1E3A5F;font-weight:bold">${appUrl.replace(/^https?:\/\//, "")}/application</a>.<br>Une question ? Répondez simplement à cet e-mail${settings.contact.supportWhatsapp ? " ou écrivez-nous sur WhatsApp" : ""}.</p><p style="margin:14px 0 0;font-size:14px;line-height:21px;color:#334155">À très vite sur ActuHome,<br><strong>L'équipe ActuHome</strong></p>`;

  const subject = prenom ? `Bienvenue sur ActuHome, ${prenom} !` : "Bienvenue sur ActuHome !";
  const title = prenom ? `Bienvenue, ${prenom} !` : "Bienvenue sur ActuHome !";
  const html = renderBrandedEmail({
    preheader: seller
      ? "Votre espace vendeur est prêt : publiez votre première annonce gratuitement."
      : "Votre compte est prêt : trouvez votre prochain logement en RDC.",
    tag: "Bienvenue",
    title,
    bodyHtml,
    cta,
    reason: WELCOME_REASON,
    afterHtml: after,
    settings,
  });

  const text = toText({
    title,
    lines: [
      hello,
      "",
      intro,
      "",
      "Pour bien démarrer :",
      ...steps.map((s, i) => `${i + 1}. ${s.title} — ${s.text}`),
      "",
      tip,
      "",
      `Application Android : ${appUrl}/application`,
      "Une question ? Répondez simplement à cet e-mail.",
      "",
      "L'équipe ActuHome",
    ],
    cta,
    footer: WELCOME_REASON,
  });

  return { subject, html, text };
}
