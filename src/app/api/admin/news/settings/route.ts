import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { saveNewsSettings } from "@/lib/news/repo";

/** Réglages généraux des actualités (validation automatique par l'IA). */
export async function PATCH(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const body = (await req.json().catch(() => null)) as { aiAutoValidate?: unknown } | null;
  if (!body || typeof body.aiAutoValidate !== "boolean") {
    return NextResponse.json({ error: "Requête invalide." }, { status: 400 });
  }
  const settings = await saveNewsSettings({ aiAutoValidate: body.aiAutoValidate });
  await recordAdminAction({
    adminId: auth.admin.id,
    action: "news_settings",
    targetLabel: body.aiAutoValidate ? "validation par l'IA activée" : "validation par l'IA désactivée",
    details: settings,
  });
  return NextResponse.json({ settings });
}
