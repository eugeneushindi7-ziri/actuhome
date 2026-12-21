import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { deleteSource, getSource, updateSource } from "@/lib/news/repo";
import { parseSourceInput } from "@/lib/news/source-input";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const current = await getSource(id);
  if (!current) return NextResponse.json({ error: "Source introuvable." }, { status: 404 });
  const parsed = parseSourceInput(await req.json().catch(() => null), true);
  if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
  const next = { ...parsed.value };
  // Publication automatique seulement pour une source de confiance.
  if (next.autoPublish && !(next.trusted ?? current.trusted)) {
    return NextResponse.json({ error: "Marquez d'abord la source comme fiable." }, { status: 400 });
  }
  if (next.trusted === false) next.autoPublish = false;
  try {
    const source = await updateSource(id, next);
    await recordAdminAction({ adminId: auth.admin.id, action: "news_source_update", targetLabel: current.name, details: next });
    return NextResponse.json({ source });
  } catch (error) {
    if (error instanceof Error && /duplicate|unique/i.test(error.message)) {
      return NextResponse.json({ error: "Cette adresse est déjà enregistrée." }, { status: 409 });
    }
    console.error("Actualités : modification de source impossible.", error);
    return NextResponse.json({ error: "Modification impossible." }, { status: 500 });
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const current = await getSource(id);
  if (!current) return NextResponse.json({ error: "Source introuvable." }, { status: 404 });
  await deleteSource(id);
  await recordAdminAction({ adminId: auth.admin.id, action: "news_source_delete", targetLabel: current.name, details: { url: current.url } });
  return NextResponse.json({ ok: true });
}
