import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getSiteSettings } from "@/lib/admin-repo";
import { renderMarketingEmail } from "@/lib/app-emails";
import { parseCampaignInput } from "@/lib/marketing-input";
import { MARKETING_KINDS } from "@/lib/marketing-repo";

export const dynamic = "force-dynamic";

/** Rendu HTML exact de l'e-mail, pour l'aperçu dans l'espace administrateur. */
export async function POST(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const parsed = parseCampaignInput({
    ...body,
    subject: body.subject || "Objet de l'e-mail",
    headline: body.headline || "Titre de votre message",
    body: body.body || "Votre message apparaîtra ici.",
  });
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const input = parsed.input;
  const rendered = renderMarketingEmail(
    {
      subject: input.subject,
      preheader: input.preheader,
      kindLabel: MARKETING_KINDS[input.kind],
      headline: input.headline,
      body: input.body,
      imageUrl: input.imageUrl,
      ctaLabel: input.ctaLabel,
      ctaUrl: input.ctaUrl,
      promoCode: input.promoCode,
      promoDetail: input.promoDetail,
    },
    { userId: auth.admin.id, fullName: "Marie Kabila" },
    await getSiteSettings()
  );
  return NextResponse.json({ subject: rendered.subject, html: rendered.html }, { headers: NO_STORE });
}
