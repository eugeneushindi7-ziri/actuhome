import { NextResponse } from "next/server";
import { NO_STORE, requireOwnerAdmin } from "@/lib/admin-auth";
import { getNewsSettings, getNewsStats, listSources } from "@/lib/news/repo";
import { newsAiModel, newsAiProvider } from "@/lib/news/ai";
import { NEWS_CATEGORIES } from "@/lib/news/taxonomy";

export const dynamic = "force-dynamic";

/** Vue d'ensemble : statistiques, sources, état de l'IA. */
export async function GET() {
  const auth = await requireOwnerAdmin();
  if (auth.response) return auth.response;
  try {
    const [stats, sources, settings] = [await getNewsStats(), await listSources(), await getNewsSettings()];
    return NextResponse.json(
      {
        stats,
        sources,
        settings,
        ai: { configured: newsAiProvider() !== null, provider: newsAiProvider(), model: newsAiModel() },
        categories: NEWS_CATEGORIES.map((c) => ({ slug: c.slug, label: c.label })),
      },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error("Actualités : vue d'ensemble indisponible.", error);
    return NextResponse.json({ error: "Données indisponibles." }, { status: 500 });
  }
}
