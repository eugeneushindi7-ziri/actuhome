import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getSiteSettings, recordAdminAction, saveSiteSettings } from "@/lib/admin-repo";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  return NextResponse.json({ settings: await getSiteSettings() }, { headers: NO_STORE });
}

export async function PUT(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => null)) as { settings?: unknown; section?: string } | null;
  if (!body?.settings) {
    return NextResponse.json({ error: "Réglages manquants." }, { status: 400 });
  }
  try {
    const settings = await saveSiteSettings(body.settings, auth.admin.id);
    await recordAdminAction({
      adminId: auth.admin.id,
      action: "settings_update",
      targetLabel: typeof body.section === "string" ? body.section.slice(0, 60) : "Réglages",
    });
    return NextResponse.json({ ok: true, settings }, { headers: NO_STORE });
  } catch (error) {
    console.error("Enregistrement des réglages impossible.", error);
    return NextResponse.json({ error: "Enregistrement impossible. Réessayez." }, { status: 500 });
  }
}
