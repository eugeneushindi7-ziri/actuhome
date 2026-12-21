import { NextResponse } from "next/server";
import { requireOwnerAdmin } from "@/lib/admin-auth";
import { recordAdminAction } from "@/lib/admin-repo";
import { getArticle, updateArticle, type ArticlePatch } from "@/lib/news/repo";
import { refreshNewsPages } from "@/lib/news/refresh";
import { NEWS_CATEGORY_SLUGS } from "@/lib/news/taxonomy";

const ACTIONS: Record<string, ArticlePatch["status"]> = {
  publish: "published",
  unpublish: "unpublished",
  reject: "rejected",
  restore: "pending",
};

function text(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/\s+/g, " ").trim().slice(0, max);
}

/** Modifier, publier, dépublier, refuser ou remettre à valider un article. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireOwnerAdmin(req);
  if (auth.response) return auth.response;
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "Requête invalide." }, { status: 400 });

  const current = await getArticle(id);
  if (!current) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });

  const patch: ArticlePatch = {};
  const title = text(body.title, 220);
  const summary = text(body.summary, 1200);
  if (title !== undefined) {
    if (title.length < 10) return NextResponse.json({ error: "Titre trop court." }, { status: 400 });
    patch.title = title;
  }
  if (summary !== undefined) {
    if (summary.length < 40) return NextResponse.json({ error: "Résumé trop court (40 caractères minimum)." }, { status: 400 });
    patch.summary = summary;
  }
  if (body.categorySlug !== undefined) {
    if (body.categorySlug !== null && !NEWS_CATEGORY_SLUGS.includes(body.categorySlug as never)) {
      return NextResponse.json({ error: "Catégorie inconnue." }, { status: 400 });
    }
    patch.categorySlug = body.categorySlug as string | null;
  }
  if (body.city !== undefined) patch.city = text(body.city, 80) || null;
  if (body.province !== undefined) patch.province = text(body.province, 80) || null;
  const action = typeof body.action === "string" ? body.action : null;
  if (action) {
    if (!(action in ACTIONS)) return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
    patch.status = ACTIONS[action];
    if (patch.status === "published") {
      const finalSummary = patch.summary ?? current.summary;
      if (finalSummary.trim().length < 40) {
        return NextResponse.json({ error: "Rédigez un résumé (40 caractères minimum) avant de publier." }, { status: 400 });
      }
      if (!(patch.categorySlug ?? current.categorySlug)) {
        return NextResponse.json({ error: "Choisissez une catégorie avant de publier." }, { status: 400 });
      }
    }
  }

  const updated = await updateArticle(id, patch, auth.admin.id);
  if (!updated) return NextResponse.json({ error: "Article introuvable." }, { status: 404 });
  await recordAdminAction({
    adminId: auth.admin.id,
    action: action ? `news_${action}` : "news_edit",
    targetLabel: updated.title,
    details: { articleId: id, fields: Object.keys(patch) },
  });
  if (current.status === "published" || updated.status === "published") refreshNewsPages();
  return NextResponse.json({ article: updated });
}
