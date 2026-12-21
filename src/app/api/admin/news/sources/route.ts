import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { createSource, type SourceInput } from "@/lib/news/repo";
import { parseSourceInput } from "@/lib/news/source-input";

export async function POST(req: Request) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const parsed = parseSourceInput(await req.json().catch(() => null), false);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  try {
    const source = await createSource(parsed.value as SourceInput);
    await recordAdminAction({ adminId: auth.admin.id, action: "news_source_create", targetLabel: source.name, details: { url: source.url } });
    return NextResponse.json({ source }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && /duplicate|unique/i.test(error.message)) {
      return NextResponse.json({ error: "Cette adresse est déjà enregistrée." }, { status: 409 });
    }
    console.error("Actualités : création de source impossible.", error);
    return NextResponse.json({ error: "Création impossible." }, { status: 500 });
  }
}
