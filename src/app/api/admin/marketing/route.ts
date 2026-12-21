import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { getEmailDeliveryInfo, isEmailDeliveryConfigured } from "@/lib/auth-delivery";
import { parseCampaignInput } from "@/lib/marketing-input";
import {
  countAudiences,
  countMarketingEmailsSentToday,
  listCampaigns,
  saveCampaign,
} from "@/lib/marketing-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  try {
    const [campaigns, audiences, sentToday] = await Promise.all([
      listCampaigns(),
      countAudiences(),
      countMarketingEmailsSentToday(),
    ]);
    return NextResponse.json(
      { campaigns, audiences, sentToday, emailConfigured: isEmailDeliveryConfigured(), delivery: getEmailDeliveryInfo() },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Campagnes indisponibles.", error);
    return NextResponse.json({ error: "Campagnes indisponibles." }, { status: 500 });
  }
}

/** Crée ou met à jour un brouillon. */
export async function POST(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseCampaignInput(body);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const id = typeof body.id === "string" && body.id ? body.id : undefined;
    const campaign = await saveCampaign(parsed.input, auth.admin.id, id);
    if (!id) {
      await recordAdminAction({
        adminId: auth.admin.id,
        action: "campaign_create",
        targetLabel: campaign.name,
      });
    }
    return NextResponse.json({ ok: true, campaign }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error && error.message.includes("brouillon") ? error.message : "Enregistrement impossible.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
