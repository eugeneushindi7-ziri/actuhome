import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getSiteSettings, recordAdminAction } from "@/lib/admin-repo";
import { sendMarketingEmail, type MarketingContent } from "@/lib/app-emails";
import { isEmailDeliveryConfigured } from "@/lib/auth-delivery";
import {
  MARKETING_KINDS,
  cancelCampaign,
  claimRecipients,
  deleteDraftCampaign,
  getCampaign,
  launchCampaign,
  markRecipient,
  refreshCampaignProgress,
  releaseQuotaBlocked,
  retryFailedRecipients,
  saveCampaign,
  type MarketingCampaign,
} from "@/lib/marketing-repo";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

/**
 * Taille d'un lot : envoyé en une requête (moins de 60 s même avec un SMTP lent).
 * Les envois partent un par un, espacés : les rafales d'e-mails identiques sont
 * un signal fort de spam pour Gmail, Yahoo et Outlook.
 */
const BATCH_SIZE = 10;
const CONCURRENCY = 1;
const PAUSE_BETWEEN_SENDS_MS = 1500;
const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function contentOf(campaign: MarketingCampaign): MarketingContent {
  return {
    subject: campaign.subject,
    preheader: campaign.preheader,
    kindLabel: MARKETING_KINDS[campaign.kind],
    headline: campaign.headline,
    body: campaign.body,
    imageUrl: campaign.imageUrl,
    ctaLabel: campaign.ctaLabel,
    ctaUrl: campaign.ctaUrl,
    promoCode: campaign.promoCode,
    promoDetail: campaign.promoDetail,
  };
}

function describeSmtpError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (/quota|limit|rate|421|450|452|454|550 5\.4\.5/i.test(message)) return "Limite d'envoi du fournisseur atteinte";
  if (/recipient|mailbox|5\.1\.1|user unknown|does not exist/i.test(message)) return "Adresse refusée par la messagerie";
  return "Refusé par le serveur d'envoi";
}

export async function GET(_req: Request, { params }: Params) {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });
  return NextResponse.json({ campaign }, { headers: NO_STORE });
}

export async function POST(req: Request, { params }: Params) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const admin = auth.admin;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const action = typeof body.action === "string" ? body.action : "";
  const campaign = await getCampaign(id);
  if (!campaign) return NextResponse.json({ error: "Campagne introuvable." }, { status: 404 });

  const needsEmail = action === "test" || action === "launch" || action === "process" || action === "retry";
  if (needsEmail && !isEmailDeliveryConfigured()) {
    return NextResponse.json({ error: "L'envoi d'e-mails n'est pas configuré sur le serveur." }, { status: 503 });
  }

  try {
    switch (action) {
      case "test": {
        const settings = await getSiteSettings();
        await sendMarketingEmail(
          { userId: admin.id, email: admin.email, fullName: admin.fullName },
          { ...contentOf(campaign), subject: `[TEST] ${campaign.subject}` },
          settings
        );
        return NextResponse.json({ ok: true, message: `E-mail de test envoyé à ${admin.email}.` });
      }
      case "launch": {
        const total = await launchCampaign(id);
        await recordAdminAction({
          adminId: admin.id,
          action: "campaign_launch",
          targetLabel: campaign.name,
          details: { total, audience: campaign.audience },
        });
        return NextResponse.json({
          ok: true,
          total,
          campaign: await getCampaign(id),
          message: total ? `Envoi lancé vers ${total} destinataire(s).` : "Aucun destinataire pour ce public.",
        });
      }
      case "process": {
        const settings = await getSiteSettings();
        const content = contentOf(campaign);
        const batch = await claimRecipients(id, BATCH_SIZE);
        let quotaHit = false;
        for (let i = 0; i < batch.length; i += CONCURRENCY) {
          const slice = batch.slice(i, i + CONCURRENCY);
          await Promise.all(
            slice.map(async (recipient) => {
              try {
                await sendMarketingEmail(recipient, content, settings);
                await markRecipient(id, recipient.userId, { ok: true });
              } catch (error) {
                const reason = describeSmtpError(error);
                if (reason.startsWith("Limite")) quotaHit = true;
                await markRecipient(id, recipient.userId, { ok: false, error: reason });
              }
            })
          );
          if (quotaHit) break;
          if (i + CONCURRENCY < batch.length) await pause(PAUSE_BETWEEN_SENDS_MS);
        }
        if (quotaHit) {
          // Les destinataires non traités de ce lot restent en attente pour plus tard.
          await releaseQuotaBlocked(id);
        }
        const updated = await refreshCampaignProgress(id);
        return NextResponse.json({ ok: true, processed: batch.length, quotaHit, campaign: updated }, { headers: NO_STORE });
      }
      case "retry": {
        const count = await retryFailedRecipients(id);
        return NextResponse.json({ ok: true, count, campaign: await getCampaign(id), message: `${count} envoi(s) relancé(s).` });
      }
      case "cancel": {
        await cancelCampaign(id);
        await recordAdminAction({ adminId: admin.id, action: "campaign_cancel", targetLabel: campaign.name });
        return NextResponse.json({ ok: true, campaign: await getCampaign(id), message: "Envoi arrêté." });
      }
      case "duplicate": {
        const copy = await saveCampaign(
          {
            name: `${campaign.name} (copie)`.slice(0, 120),
            subject: campaign.subject,
            preheader: campaign.preheader,
            kind: campaign.kind,
            headline: campaign.headline,
            body: campaign.body,
            imageUrl: campaign.imageUrl,
            ctaLabel: campaign.ctaLabel,
            ctaUrl: campaign.ctaUrl,
            promoCode: campaign.promoCode,
            promoDetail: campaign.promoDetail,
            audience: campaign.audience,
          },
          admin.id
        );
        return NextResponse.json({ ok: true, campaign: copy, message: "Copie créée en brouillon." });
      }
      case "delete": {
        const deleted = await deleteDraftCampaign(id);
        if (!deleted) return NextResponse.json({ error: "Seul un brouillon peut être supprimé." }, { status: 400 });
        return NextResponse.json({ ok: true, deleted: true, message: "Brouillon supprimé." });
      }
      default:
        return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    }
  } catch (error) {
    console.error(`Action de campagne « ${action} » impossible.`, error);
    const message =
      error instanceof Error && /campagne|brouillon/i.test(error.message)
        ? error.message
        : action === "test"
        ? "L'e-mail de test n'a pas pu être envoyé. Vérifiez la configuration e-mail."
        : "L'action a échoué. Réessayez.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
